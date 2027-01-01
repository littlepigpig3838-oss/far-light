const TAU = 2 * Math.PI;
const palettes = new WeakMap();

function palette(T) {
  if (!palettes.has(T)) {
    // Solid preview finishes. The game can replace them by material name.
    const finishes = {
      paint_a: [0xa9a69c, 0.36, 0.50], paint_b: [0x8a6a2c, 0.40, 0.50],
      bare_alu: [0xadaeaa, 0.78, 0.32], steel: [0x69747a, 0.82, 0.32],
      heat_metal: [0x6d584b, 0.76, 0.43], dark_metal: [0x323a3b, 0.68, 0.42],
      carbon: [0x282d2e, 0.24, 0.50], foil_gold: [0xb88b38, 0.77, 0.36],
      foil_silver: [0xb0ac9d, 0.70, 0.38], rubber: [0x302d28, 0.08, 0.64],
      glass: [0x526d66, 0.28, 0.17], solar: [0x263d4d, 0.48, 0.26],
      light: [0xe6dbc0, 0.12, 0.27], cable: [0x464742, 0.16, 0.57],
      fabric: [0x505c36, 0.02, 0.86],
    };
    palettes.set(T, Object.fromEntries(Object.entries(finishes).map(([name, [color, metalness, roughness]]) => [
      name, new T.MeshStandardMaterial({
        name, color, metalness, roughness,
        ...(name === 'glass' && { transparent: true, opacity: 0.48, depthWrite: false }),
        ...(name === 'light' && { emissive: 0xb49d72, emissiveIntensity: 0.45 }),
      }),
    ])));
  }
  return palettes.get(T);
}

function toolkit(T, title) {
  const materials = palette(T);
  const v = (point) => new T.Vector3(...point);
  const up = v([0, 1, 0]);

  function group(parent, name, at = [0, 0, 0]) {
    const node = new T.Group();
    node.name = name;
    node.position.set(...at);
    parent?.add(node);
    return node;
  }

  const root = group(null, title);
  function mesh(name, geometry, finish, parent = root) {
    const node = new T.Mesh(geometry, materials[finish]);
    node.name = name;
    parent.add(node);
    return node;
  }

  function box(name, size, at, finish, parent = root) {
    const geometry = new T.BoxGeometry(...size);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      if (normal.getX(i)) uv.setXY(i, -Math.sign(normal.getX(i)) * z, y);
      else if (normal.getY(i)) uv.setXY(i, x, -Math.sign(normal.getY(i)) * z);
      else uv.setXY(i, Math.sign(normal.getZ(i)) * x, y);
    }
    const node = mesh(name, geometry, finish, parent);
    node.position.set(...at);
    return node;
  }

  // Chamfered corners and beveled face edges, with each machined face unwrapped in meters.
  function plate(name, [w, h, d], at, finish, parent = root) {
    const bevel = Math.min(w, h, d) * 0.15;
    const corner = Math.min(w, h) * 0.12;
    const outline = (inset, z) => {
      const x = w / 2 - inset, y = h / 2 - inset;
      const c = Math.min(corner, x * 0.75, y * 0.75);
      return [[x-c,y,z],[-x+c,y,z],[-x,y-c,z],[-x,-y+c,z],
        [-x+c,-y,z],[x-c,-y,z],[x,-y+c,z],[x,y-c,z]];
    };
    const rings = [
      outline(bevel, -d / 2), outline(0, -d / 2 + bevel),
      outline(0, d / 2 - bevel), outline(bevel, d / 2),
    ];
    const p = [], uv = [];
    function tri(a, b, c, ta, tb, tc) {
      p.push(...a, ...b, ...c);
      uv.push(...ta, ...tb, ...tc);
    }
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      for (let i = 0; i < 3; i++) {
        const a = rings[i][j], b = rings[i][k], c = rings[i+1][k], e = rings[i+1][j];
        const axis = v(b).sub(v(a)).normalize();
        const across = v(e).sub(v(a));
        across.addScaledVector(axis, -across.dot(axis)).normalize();
        const project = (point) => {
          const delta = v(point).sub(v(a));
          return [delta.dot(axis), delta.dot(across)];
        };
        tri(a, b, c, project(a), project(b), project(c));
        tri(a, c, e, project(a), project(c), project(e));
      }
      const back = [rings[0][k], rings[0][j], [0, 0, -d / 2]];
      const front = [rings[3][j], rings[3][k], [0, 0, d / 2]];
      tri(...back, ...back.map(([x, y]) => [-x, y]));
      tri(...front, ...front.map(([x, y]) => [x, y]));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const node = mesh(name, geometry, finish, parent);
    node.position.set(...at);
    return node;
  }

  function cylinder(name, a, b, r, finish, sides = 48, endRadius = r, parent = root) {
    const start = v(a), axis = v(b).sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(endRadius, r, length, sides);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        const radius = i <= sides ? endRadius : r;
        uv.setXY(i, uv.getX(i) * TAU * radius, uv.getY(i) * Math.hypot(length, endRadius - r));
      } else {
        uv.setXY(i, position.getX(i), -Math.sign(normal.getY(i)) * position.getZ(i));
      }
    }
    const node = mesh(name, geometry, finish, parent);
    node.position.copy(start.addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(up, axis.normalize());
    return node;
  }

  function lathe(name, profile, finish, { sides = 48, parent = root, aspect = 1, quilt = false } = {}) {
    const p = [], n = [], uv = [], indices = [];
    const rows = profile.length;
    const first = profile[0], last = profile.at(-1);
    const closed = first[0] === last[0] && first[1] === last[1];
    const edge = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const length = Math.hypot(dx, dy);
      return [dy / length, -dx / length];
    };
    const normals = profile.map((point, j) => {
      const previous = profile[j-1] ?? (closed ? profile[rows-2] : null);
      const next = profile[j+1] ?? (closed ? profile[1] : null);
      const a = previous ? edge(previous, point) : edge(point, next);
      const b = next ? edge(point, next) : a;
      return [a[0] + b[0], a[1] + b[1]];
    });
    let arc = 0;
    for (let i = 0; i <= sides; i++) {
      const theta = i / sides * TAU;
      const x = Math.sin(theta) * aspect, z = Math.cos(theta);
      const radialScale = Math.hypot(x, z);
      if (i > 0) {
        const previous = theta - TAU / sides;
        arc += Math.hypot(x - aspect*Math.sin(previous), z - Math.cos(previous));
      }
      let travel = 0;
      for (let j = 0; j < rows; j++) {
        const [r, y] = profile[j], [nr, ny] = normals[j];
        if (j) travel += Math.hypot((r - profile[j-1][0]) * radialScale, y - profile[j-1][1]);
        // Two shallow wrinkle pitches break up reflections on formed blanket panels.
        const blend = quilt && j > 0 && j < rows - 1 ? Math.sin(Math.PI*j/(rows-1)) : 0;
        const wrinkle = (2 + Math.sin(theta*11+j*1.34) + Math.sin(theta*19-j*0.82)) / 4;
        const inset = Math.min(r*0.005,0.003) * wrinkle * blend;
        p.push((r-inset)*x, y, (r-inset)*z);
        v([nr * x / (aspect * aspect), ny, nr * z]).normalize().toArray(n, n.length);
        uv.push(r * arc, travel);
        if (i === sides || j === rows - 1) continue;
        const a = i * rows + j, b = a + rows;
        if (r > 0) indices.push(a, b, a + 1);
        if (profile[j+1][0] > 0) indices.push(a + 1, b, b + 1);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    if (quilt) {
      geometry.computeVertexNormals();
      const attribute = geometry.attributes.normal;
      for (let j = 0; j < rows; j++) {
        if (profile[j][0] === 0) {
          for (let i = 0; i <= sides; i++) attribute.setXYZ(i*rows+j,0,j === 0 ? -1 : 1,0);
        } else {
          const end = sides*rows+j;
          const joined = new T.Vector3().fromBufferAttribute(attribute,j)
            .add(new T.Vector3().fromBufferAttribute(attribute,end)).normalize();
          attribute.setXYZ(j,...joined);
          attribute.setXYZ(end,...joined);
        }
      }
    }
    return mesh(name, geometry, finish, parent);
  }

  function ring(name, inner, outer, lo, hi, finish, options) {
    const b = Math.min((outer - inner) * 0.23, (hi - lo) * 0.22, 0.006);
    return lathe(name, [[outer-b,lo],[outer,lo+b],[outer,hi-b],[outer-b,hi],
      [inner+b,hi],[inner,hi-b],[inner,lo+b],[inner+b,lo],[outer-b,lo]], finish, options);
  }

  function strap(name, inner, outer, lo, hi, finish) {
    return lathe(name, [[outer,lo],[outer,hi],[inner,hi],[inner,lo],[outer,lo]], finish);
  }

  function drum(name, lower, upper, lo, hi, finish, options) {
    const b = Math.min(lower * 0.13, upper * 0.13, (hi - lo) * 0.18, 0.012);
    const rAt = (y) => lower + (upper - lower) * (y - lo) / (hi - lo);
    return lathe(name, [[0,lo],[lower-b,lo],[rAt(lo+b),lo+b],
      [rAt(hi-b),hi-b],[upper-b,hi],[0,hi]], finish, options);
  }

  function line(name, points, radius, finish = 'cable', parent = root) {
    const curve = new T.CatmullRomCurve3(points.map(v));
    const geometry = new T.TubeGeometry(curve, Math.max(6, (points.length - 1) * 4), radius, 8);
    const uv = geometry.attributes.uv, length = curve.getLength();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * TAU * radius);
    }
    return mesh(name, geometry, finish, parent);
  }

  function emblem(at, width, parent = root) {
    // Yinghuo maker's mark: three offset cuts around an open crystal center.
    const mark = group(parent, '螢石三晶徽', at);
    for (const [x, y, a] of [[-0.28,0.05,0.56],[0.05,0.22,-0.54],[0.23,-0.17,0.56]]) {
      box('Crystal facet', [width * 0.35, width * 0.12, width * 0.026],
        [x * width, y * width, 0], 'paint_b', mark).rotation.z = a;
    }
    return mark;
  }
  return { root, group, box, plate, cylinder, lathe, ring, strap, drum, line, emblem };
}

const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];
const dark = 'dark_metal', alu = 'bare_alu', gold = 'foil_gold', steel = 'steel';

function frames(k, h, r0, r1, inner, height = 0.12, sides = 48) {
  for (const [name, r, lo, hi] of [
    ['Lower',r0,0,height*h], ['Upper',r1,(1-height)*h,h],
  ]) {
    k.ring(name + ' machined interface', Math.min(inner, r * 0.85), r, lo, hi, alu, { sides });
    const count = Math.min(24, Math.max(6, Math.round(r * 13)));
    const pitch = (r + Math.min(inner, r * 0.85)) / 2;
    const size = Math.min(0.012, r * 0.028, (r - pitch) * 0.32);
    const y = name === 'Lower' ? hi : lo;
    const shift = Math.min(h * 0.028, size * 0.65) * (name === 'Lower' ? 1 : -1);
    for (let i = 0; i < count; i++) {
      const a = TAU * (i + 0.25) / count;
      k.cylinder('Captive flange screw', polar(pitch, y, a), polar(pitch, y + shift, a), size, steel, 6);
    }
  }
}

function radial(k, name, a, radius, y, size, finish, beveled = false) {
  const pod = k.group(k.root, name, polar(radius, y, a));
  pod.rotation.y = a;
  (beveled ? k.plate : k.box)(name + ' case', size, [0,0,0], finish, pod);
  return pod;
}

function jacket(k, r, lo, hi, rows, seams, finish = gold) {
  k.lathe('Formed thermal blanket', [[r*0.97,lo],[r,lo+(hi-lo)*0.09],
    [r,lo+(hi-lo)*0.30],[r,(lo+hi)/2],[r,hi-(hi-lo)*0.30],
    [r,hi-(hi-lo)*0.09],[r*0.97,hi]], finish, { quilt:true });
  for (let j = 1; j <= rows; j++) {
    const y = lo + (hi - lo) * j / (rows + 1);
    k.ring('Lapped insulation closure', r * 0.997, r * 1.009, y - (hi-lo)*0.009,
      y + (hi-lo)*0.009, j % 2 ? 'paint_b' : 'foil_silver');
  }
  for (let i = 0; i < seams; i++) {
    const a = (i + 0.15) * TAU / seams;
    radial(k, 'Axial blanket overlap', a, r * 0.999, (lo+hi)/2,
      [r*0.027,(hi-lo)*0.88,r*0.011], 'paint_b');
  }
}

function radialService(k, a, r, h, wide = 1, clearance = r) {
  const width = Math.min(r * 0.32, h * 0.93) * wide;
  const depth = Math.min(h * 0.084, r * 0.075);
  const pod = radial(k, 'Avionics access tray', a, r-depth*0.3, h*0.50,
    [width, h*0.51, depth], alu, true);
  const face = depth * 0.48;
  k.plate('Connector insert', [width*0.56,h*0.16,depth*0.72], [0,h*0.106,face], dark, pod);
  for (const x of [-0.17, 0.17]) {
    k.cylinder('Keyed receptacle', [width*x,h*0.106,face],
      [width*x,h*0.106,depth*0.93], Math.min(depth*0.38, width*0.09), steel, 12, undefined, pod);
  }
  k.emblem([width*0.18,-h*0.115,face+depth*0.06], width*0.40, pod);
  const localZ = Math.min(depth * 1.13, (clearance-r)*0.58 + depth*0.35);
  const wire = Math.min(depth * 0.17, width * 0.037);
  for (const x of [-0.17, 0.17]) {
    k.line('Sleeved avionics loop', [[width*x,h*0.106,depth*0.85],
      [width*x,h*0.036,localZ],[width*(x-0.15),-h*0.065,localZ],
      [width*(x-0.15),-h*0.20,depth*0.22]], wire, 'cable', pod);
  }
  k.box('Harness lacing bridge', [width*0.46,h*0.027,depth*0.22],
    [-width*0.12,-h*0.042,localZ], 'foil_silver', pod);
}

function avionics(k, h, r0, r1, variant) {
  const r = Math.min(r0, r1);
  const hex = variant === 'hex';
  const sides = hex ? 6 : 48;
  const inner = r * (variant === 'coreL' ? 0.71 : 0.43);
  frames(k,h,r0,r1,inner,hex ? 0.14 : 0.12,sides);
  if (hex) {
    k.drum('Hexagonal shielded vault',r*0.91,r*0.91,h*0.09,h*0.91,gold,{ sides });
    for (let i = 0; i < 6; i++) {
      const a = TAU*i/6;
      radial(k,'Corner extrusion',a,r*0.88,h*0.50,[r*0.10,h*0.78,r*0.10],alu,true);
      if (i % 2 === 0) radialService(k,a+TAU/12,r*0.80,h,1.05,r);
      else radial(k,'Flat thermal doubler',a+TAU/12,r*0.79,h*0.50,
        [r*0.52,h*0.61,r*0.025],'foil_silver');
    }
    return;
  }
  if (variant === 'probe') {
    k.drum('Shielded octagonal avionics bus',r*0.83,r*0.83,h*0.08,h*0.92,gold,{ sides: 8 });
    k.drum('Upper octagonal radiation shield',r*0.90,r*0.88,h*0.71,h*0.88,'foil_silver',{ sides: 8 });
    for (let i = 0; i < 8; i++) {
      const a = TAU*i/8;
      radial(k,'Octagonal corner stringer',a,r*0.83,h*0.50,[r*0.072,h*0.75,r*0.082],alu,true);
      if (i % 2 === 0) radialService(k,a+TAU/16,r*0.78,h,1.2,r);
    }
    k.drum('Recessed datum cover',r*0.51,r*0.51,h*0.89,h*0.965,dark);
    return;
  }
  const large = variant === 'coreL';
  const shell = r*(large ? 0.89 : 0.84);
  jacket(k,shell,h*0.10,h*0.90,large ? 0 : 1,large ? 12 : 6);
  k.ring('Recessed inner bus wall',inner,inner+r*0.052,h*0.09,h*0.91,dark);
  const stations = large ? 6 : Math.max(3,Math.min(4,Math.round(r*5)));
  for (let i = 0; i < stations; i++) {
    const a = TAU*i/stations;
    radial(k,'Radial load bridge',a,(shell+inner)/2,h*0.50,
      [Math.min(r*0.17,h*0.49),h*0.77,shell-inner+r*0.042],alu,true);
    if (!large || i % 2 === 0) radialService(k,a,shell+r*0.025,h,large ? 1.18 : 1,r);
    if (large) {
      for (const f of [-1,0,1]) radial(k,'Inverter radiator fin',a+0.16,shell+r*0.025,
        h*(0.50+f*0.11),[r*0.10,h*0.042,r*0.060],dark);
    }
  }
}

function cube(k, h, [x, z]) {
  for (const y of [h*0.055,h*0.945]) {
    const deck = k.plate('Square chamfered endplate',[2*x,2*z,h*0.11],[0,y,0],alu);
    deck.rotation.x = Math.PI/2;
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const direction = y > h/2 ? -1 : 1;
      k.cylinder('Deck hex screw',[sx*x*0.85,y,sz*z*0.85],
        [sx*x*0.85,y+direction*h*0.074,sz*z*0.85],0.009,steel,6);
    }
  }
  k.plate('Foil-enclosed processor cube',[x*1.61,h*0.84,z*1.61],[0,h/2,0],gold);
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    k.plate('Extruded angle cage',[x*0.21,h*0.86,z*0.21],[sx*x*0.84,h/2,sz*z*0.84],alu);
  }
  for (const a of [0,TAU/4,TAU/2,3*TAU/4]) {
    const radius = Math.abs(Math.cos(a)) > 0.5 ? z : x;
    radialService(k,a,radius*0.83,h,1.3,radius);
    radial(k,'Blanket edge clamp',a,radius*0.817,h*0.26,[radius*1.39,h*0.035,radius*0.06],alu);
    radial(k,'Blanket edge clamp',a,radius*0.817,h*0.74,[radius*1.39,h*0.035,radius*0.06],alu);
  }
  for (const xSign of [-1,1]) {
    k.line('Tied deck-to-deck cable',[ [xSign*x*0.59,h*0.11,z*0.81],
      [xSign*x*0.64,h*0.29,z*0.88],[xSign*x*0.64,h*0.72,z*0.88],
      [xSign*x*0.56,h*0.89,z*0.81] ],z*0.013);
    for (const y of [0.40,0.61]) k.box('Deck harness keeper',[x*0.16,h*0.022,z*0.10],
      [xSign*x*0.64,h*y,z*0.844],alu);
  }
}

function sphere(k, name, r, halfHeight, centerY, finish, z = 0, steps = 18) {
  const profile = Array.from({length:steps+1}, (_,i) => {
    const angle = Math.PI*i/steps;
    return [i === 0 || i === steps ? 0 : r*Math.sin(angle),centerY-halfHeight*Math.cos(angle)];
  });
  const shape = k.lathe(name,profile,finish,{ quilt:finish === gold });
  shape.position.z = z;
}

function orb(k,h,r0,r1) {
  const r = Math.min(r0,r1);
  sphere(k,'Spun electronics globe',r,h*0.475,h/2,'foil_silver');
  frames(k,h,r0,r1,r*0.90,0.06);
  k.drum('Lower polar shoe',r*0.43,r*0.57,h*0.012,h*0.109,alu);
  k.drum('Upper polar shoe',r*0.57,r*0.43,h*0.891,h*0.988,alu);
  for (const a of [0,TAU/3,2*TAU/3]) {
    for (const y of [h*0.038,h*0.962]) {
      radial(k,'Polar shoe spoke',a,r*0.70,y,[r*0.19,h*0.031,r*0.57],alu);
    }
  }
  k.ring('Split equatorial girdle',r*0.982,r,h*0.468,h*0.532,alu);
  for (let i = 0; i < 4; i++) {
    const a = TAU*(i+0.12)/4;
    const y = h*0.67;
    const socket = radial(k,'Isolated equatorial connector',a,r*0.907,y,
      [r*0.24,h*0.10,r*0.13],dark,true);
    k.emblem([0,0,r*0.076],r*0.17,socket);
    k.line('Meridional jumper',[polar(r*0.61,h*0.865,a),polar(r*0.79,h*0.78,a),
      polar(r*0.93,h*0.688,a),polar(r*0.91,h*0.65,a)],r*0.012);
  }
}

function vesselProfile(r, lo, hi, shoulder, steps = 6) {
  const bottom = Array.from({length:steps+1}, (_,i) => {
    const a = Math.PI*i/(2*steps);
    return [r*Math.sin(a),lo+shoulder*(1-Math.cos(a))];
  });
  const top = bottom.map(([p,y]) => [p,hi-(y-lo)]).reverse();
  return [...bottom,...top];
}

function tank(k,h,r0,r1,variant) {
  const r = Math.min(r0,r1), short = variant === 'short', long = variant === 'long';
  const mono = variant === 'mono' || variant === 'monoL', bank = variant === 'monoL';
  const flange = h*(long ? 0.045 : short ? 0.115 : 0.091);
  const vessel = r*(mono ? 0.83 : 0.89);
  frames(k,h,r0,r1,r*(mono ? 0.56 : 0.61),flange/h);
  k.lathe('Spun pressure vessel',vesselProfile(vessel,flange*0.65,h-flange*0.65,
    Math.min(h*0.26,r*(mono ? 0.65 : 0.68))),mono ? 'foil_silver' : gold,{ quilt:!mono });
  const rings = long ? [0.24,0.50,0.76] : short ? [0.50] : mono ? [0.39,0.61] : [0.34,0.66];
  const belt = Math.min(h*0.035,r*0.047);
  for (const y of rings) {
    k.ring('Vessel weld and restraint strap',vessel*0.989,vessel*1.036,h*y-belt/2,
      h*y+belt/2,mono ? 'paint_b' : alu);
  }
  const rails = long ? 4 : bank ? 8 : mono ? 6 : 3;
  for (let i = 0; i < rails; i++) {
    const a = TAU*(i+0.07)/rails;
    const width = r*(bank ? 0.09 : 0.11);
    radial(k,'End-to-end load spar',a,r*0.925,h/2,[width,h-1.8*flange,r*0.073],alu,true);
    for (const y of rings) radial(k,'Strap saddle',a,r*0.902,y*h,
      [width*1.72,belt*1.35,r*0.145],dark);
  }
  const runs = bank ? 4 : long || mono ? 2 : 1;
  for (let i = 0; i < runs; i++) {
    const a = TAU*(i/runs+0.19), pipeR = Math.min(r*0.020,h*0.032);
    for (const y of [flange*1.18,h-flange*1.18]) {
      k.cylinder('Flanged fluid union',polar(r*0.77,y,a),polar(r*0.939,y,a),
        pipeR*1.85,steel,12);
    }
    k.line('Clipped transfer plumbing',[polar(r*0.91,flange*1.18,a),
      polar(r*0.95,h*0.20,a),polar(r*0.95,h*0.75,a),
      polar(r*0.91,h-flange*1.18,a)],pipeR,mono ? steel : 'cable');
    for (const y of rings) {
      radial(k,'Transfer line keeper',a,r*0.923,h*y,[pipeR*3.1,belt*0.81,r*0.115],alu);
    }
  }
  const badge = radial(k,'Fluid system identification',0,r*0.919,h*(short ? 0.63 : 0.55),
    [r*0.22,Math.min(h*0.13,r*0.15),r*0.047],alu,true);
  k.emblem([0,0,r*0.028],Math.min(h*0.13,r*0.15),badge);
}

function donut(k,h,r0,r1) {
  const r = Math.min(r0,r1), hub = r*0.52, shoulder = r*0.19;
  const profile = Array.from({length:25}, (_,i) => {
    const a = TAU*i/24;
    return [r*0.735+shoulder*Math.cos(a),h*(0.50+0.395*Math.sin(a))];
  });
  profile[24] = profile[0];
  k.lathe('Annular welded propellant bladder',profile,gold);
  frames(k,h,r0,r1,r*0.82,0.13);
  k.ring('Inner tunnel protection',hub,hub+r*0.044,h*0.17,h*0.83,steel);
  k.ring('Continuous equatorial weld bead',r*0.923,r*0.938,h*0.48,h*0.52,'foil_silver');
  for (let i = 0; i < 8; i++) {
    const a = TAU*(i+0.20)/8;
    radial(k,'Annular cage standoff',a,r*0.931,h/2,[r*0.085,h*0.79,r*0.062],alu,true);
    for (const y of [h*0.13,h*0.87]) radial(k,'Tunnel tie strap',a,r*0.72,y,
      [r*0.073,h*0.070,r*0.405],alu);
  }
  const block = radial(k,'Drain and fill manifold',0,r*0.94,h*0.50,[r*0.20,h*0.42,r*0.071],alu,true);
  k.emblem([0,0,r*0.04],h*0.18,block);
  for (const x of [-1,1]) k.cylinder('Fill coupling',[r*x*0.066,0,0],
    [r*x*0.066,0,r*0.058],h*0.079,steel,12,undefined,block);
}

function batteryRing(k,h,r0,r1,large) {
  const r = Math.min(r0,r1), inner = r*(large ? 0.56 : 0.34);
  frames(k,h,r0,r1,inner,large ? 0.09 : 0.14);
  k.ring('Continuous inner battery backplane',inner,inner+r*0.075,h*0.08,h*0.92,dark);
  const banks = Math.max(6,Math.min(large ? 15 : 11,Math.round(r*(large ? 10 : 9))));
  for (let i = 0; i < banks; i++) {
    const a = i*TAU/banks, width = r*Math.min(0.48,4.3/banks);
    const cartridge = radial(k,'Removable cell cassette',a,r*0.73,h*0.50,
      [width,h*(large ? 0.76 : 0.67),r*0.36],gold,true);
    radial(k,'Cassette backplane shoe',a,(inner+r*0.60)/2,h*0.5,
      [width*0.60,h*0.24,r*0.60-inner],alu);
    k.box('Cell retaining strap',[width*1.025,h*0.077,r*0.38],[0,h*0.15,0],alu,cartridge);
    k.plate('Cassette service face',[width*0.81,h*0.32,r*0.045],
      [0,-h*0.065,r*0.187], i % 3 === 0 ? alu : dark,cartridge);
    k.box('Insulated power terminal',[width*0.30,h*0.12,r*0.043],
      [width*0.17,-h*0.065,r*0.217],'paint_b',cartridge);
    if (i % 3 === 0) k.emblem([-width*0.11,-h*0.065,r*0.218],width*0.21,cartridge);
  }
  k.ring('External bonded return bus',r*0.895,r*0.935,h*0.70,h*0.755,alu);
  k.ring('Harness raceway',r*0.89,r*0.92,h*0.20,h*0.25,dark);
}

function wheel(k,h,r0,r1) {
  const r = Math.min(r0,r1);
  frames(k,h,r0,r1,r*0.76,0.10);
  k.drum('Recessed motor stator',r*0.43,r*0.43,h*0.06,h*0.94,gold);
  k.drum('Rotor flywheel web',r*0.70,r*0.70,h*0.471,h*0.529,dark);
  k.ring('Ground inertia rim',r*0.61,r*0.86,h*0.30,h*0.70,steel);
  k.ring('Equatorial containment band',r*0.848,r*0.946,h*0.45,h*0.55,dark);
  const n = Math.max(4,Math.min(10,Math.round(r*7)));
  for (let i = 0; i < n; i++) {
    const a = TAU*i/n, width = Math.min(r*0.10,h*0.38);
    radial(k,'Rotor bearing bridge',a,r*0.65,h*0.87,[width,h*0.095,r*0.55],alu,true);
    radial(k,'Rotor bearing bridge',a,r*0.65,h*0.13,[width,h*0.095,r*0.55],alu,true);
    radial(k,'Containment cage post',a,r*0.91,h/2,[width,h*0.84,r*0.083],alu,true);
  }
  radialService(k,TAU/(2*n),r*0.89,h,1,r);
}

function backplate(k,h,w,d,strip = 0.13,full = true) {
  k.plate('Chamfered mounting backplate',[w,full ? h : h*0.73,d*strip],
    [0,h/2,d*strip/2],alu);
  const size = Math.min(w*0.062,d*0.056,h*0.029);
  for (const x of [-1,1]) for (const y of [0.20,0.80]) {
    k.cylinder('Recessed mount screw',[w*x*0.35,h*y,d*strip*0.92],
      [w*x*0.35,h*y,d*(strip+0.052)],size,steel,6);
  }
}

function sideTank(k,h,r,d,variant) {
  const round = variant === 'ball', narrow = variant === 'monoS';
  const shell = narrow ? 'foil_silver' : gold;
  const z = d-r;
  backplate(k,h,r*(round ? 0.96 : 1.21),d,0.12,round);
  if (round) sphere(k,'Spherical spun vessel',r,h*0.48,h/2,shell,z,14);
  else {
    const vessel = k.lathe('Domed sidecar pressure vessel',
      vesselProfile(r,h*0.019,h*0.981,Math.min(r*0.94,h*0.44),4),shell,{ quilt:!narrow });
    vessel.position.z = z;
  }
  const belts = round ? [0.50] : narrow ? [0.37,0.67] : [0.29,0.71];
  for (const y of belts) {
    const base = round ? r : r*0.98;
    const belt = k.strap('Vessel retaining hoop',base*0.94,r,h*(y-0.013),h*(y+0.013),alu);
    belt.position.z = z;
    k.plate('Bolted standoff saddle',[r*0.8,h*0.12,z],[0,h*y,z/2],alu);
  }
  const shoe = k.plate('Off-axis service manifold',[r*0.47,h*0.052,d*0.19],[r*0.24,h*0.12,d*0.56],dark);
  k.emblem([0,0,d*0.10],r*0.23,shoe);
  k.line('Bent fill tube',[[r*0.24,h*0.13,d*0.56],[r*0.52,h*0.20,d*0.61],
    [r*0.67,h*0.29,d*0.69],[r*0.65,h*0.39,d*0.78]],r*0.045,steel);
  if (!round) {
    for (const y of [0.028,0.972]) {
      k.cylinder('Polar drain boss',[0,h*(y < 0.5 ? 0 : y-0.03),z],
        [0,h*(y < 0.5 ? y+0.03 : 1),z],r*0.21,alu,24);
    }
  }
}

function solarTray(k, parent, width, length, thickness, columns, rows, finish = 'carbon') {
  k.plate('Solar laminate backsheet',[width,length,thickness],
    [0,0,0],finish,parent);
  const cellW = width*0.86/columns, cellH = length*0.91/rows;
  for (let col = 0; col < columns; col++) {
    const x = (col-(columns-1)/2)*cellW;
    for (let row = 0; row < rows; row++) {
      const y = (row-(rows-1)/2)*cellH;
      k.box('Interconnected photovoltaic cell',[cellW*0.94,cellH*0.94,thickness*0.18],
        [x,y,thickness*0.52],'solar',parent);
      k.box('Cell collection bus',[cellW*0.045,cellH*0.91,thickness*0.05],
        [x-cellW*0.31,y,thickness*0.614],'foil_silver',parent);
    }
  }
  for (const sign of [-1,1]) k.box('Extruded solar edge rail',[width*0.067,length,thickness*1.48],
    [sign*width*0.4665,0,thickness*0.03],alu,parent);
}

function solar(k,h,r,d,variant) {
  const fixed = variant === 'fixed', twin = variant === 'twin', extended = variant === 'extended';
  const width = 2*r, thickness = d*(fixed ? 0.30 : 0.14);
  backplate(k,h,width,d,fixed ? 0.40 : 0.16);
  if (fixed) {
    const tray = k.group(k.root,'Flush photovoltaic deck',[0,h/2,d-thickness*0.77]);
    solarTray(k,tray,width,h,thickness,2,10);
    for (const y of [0.06,0.94]) {
      k.box('Panel mounting foot',[width*0.75,h*0.07,d*0.35],[0,y*h,d*0.56],alu);
    }
    k.emblem([0,h*0.023,d-thickness*0.25],width*0.25);
    return;
  }
  const pivotZ = d*0.47, pivotY = h*0.105;
  k.plate('Solar drive motor and gearbox',[width*0.97,h*0.18,d*0.53],
    [0,pivotY,d*0.29],alu);
  k.cylinder('Hollow-axis solar tracking bearing',[0,pivotY,d*0.41],[0,pivotY,d*0.61],
    Math.min(width*0.28,h*0.06),steel);
  const panel = k.group(k.root,'panel',[0,pivotY,pivotZ]);
  const fold = k.group(panel,'move_deploy');
  fold.rotation.x = -Math.PI/2;
  const leafLength = h*(extended ? 0.81 : 0.82);
  const leaf = k.group(fold,'Primary photovoltaic laminate',[0,0,leafLength/2+h*0.026]);
  leaf.rotation.x = Math.PI/2;
  solarTray(k,leaf,width*(twin ? 1 : 0.85),leafLength,thickness,twin ? 4 : 2,extended ? 15 : 9);
  k.cylinder('Root deployment pin',[-width*0.43,0,0],[width*0.43,0,0],
    Math.min(width*0.095,h*0.019),dark,48,undefined,fold);
  if (extended) {
    const outer = k.group(fold,'move_outer',[0,-d*0.21,leafLength+h*0.023]);
    outer.rotation.x = Math.PI;
    const wing = k.group(outer,'Outer photovoltaic laminate',[0,0,leafLength*0.455]);
    wing.rotation.x = Math.PI/2;
    solarTray(k,wing,width*0.80,leafLength*0.90,thickness,2,14);
    for (const x of [-1,1]) {
      k.plate('Offset knuckle support',[width*0.141,d*0.27,h*0.035],
        [width*x*0.34,-d*0.107,leafLength],alu,fold);
    }
    k.cylinder('Outer hinge pin',[-width*0.38,0,0],[width*0.38,0,0],
      width*0.058,steel,24,undefined,outer);
  }
  const latch = k.plate('Stowage lock and separation shoe',[width*0.65,h*0.071,d*0.60],
    [0,h*0.96,d*0.70],alu);
  k.emblem([0,0,d*0.297],Math.min(width,h)*0.32,latch);
}

function pack(k,h,r,d,large) {
  const width = 2*r;
  backplate(k,h,width,d,0.17);
  k.plate('Welded battery drawer',[width*0.90,h*0.82,d*0.60],[0,h/2,d*0.47],gold);
  for (const x of [-1,1]) k.plate('Battery drawer edge channel',
    [width*0.13,h*0.89,d*0.68],[x*width*0.395,h/2,d*0.49],alu);
  const bulkhead = k.plate('Recessed power interface',[width*0.78,h*0.20,d*0.24],
    [0,h*0.785,d*0.866],dark);
  k.emblem([0,0,d*0.123],width*0.24,bulkhead);
  for (const x of [-1,1]) {
    k.cylinder('Insulated socket shroud',[x*width*0.24,h*0.785,d*0.89],
      [x*width*0.24,h*0.785,d],width*0.08,steel,16);
    k.line('Bound battery return',[ [x*width*0.24,h*0.751,d*0.91],
      [x*width*0.31,h*0.64,d*0.91],[x*width*0.31,h*0.43,d*0.86],
      [x*width*0.24,h*0.21,d*0.78] ],width*0.018);
  }
  const straps = large ? [0.28,0.42,0.56] : [0.32,0.52];
  for (const y of straps) k.plate('Compression band and wire keeper',[width*0.87,h*0.060,d*0.19],
    [0,y*h,d*0.797],alu);
}

function rtg(k,h,r,d) {
  backplate(k,h,r*2,d,0.14);
  k.plate('Generator saddle',[r*1.49,h*0.18,d*0.59],[0,h*0.24,d*0.36],alu);
  k.plate('Generator saddle',[r*1.49,h*0.18,d*0.59],[0,h*0.76,d*0.36],alu);
  const z = d-r*0.94;
  k.cylinder('Sealed thermoelectric column',[0,h*0.10,z],[0,h*0.90,z],r*0.74,'heat_metal');
  for (const y of [0.13,0.87]) {
    const collar = k.strap('Cast end collector',r*0.70,r*0.93,h*(y-0.032),h*(y+0.032),steel);
    collar.position.z = z;
  }
  for (let i = 0; i < 10; i++) {
    const a = i*TAU/10;
    const fin = radial(k,'Longitudinal thermal radiator fin',a,r*0.835,h*0.50,
      [r*0.074,h*0.66,r*0.21],dark,true);
    fin.position.z += z;
  }
  const cap = k.plate('Harness outlet yoke',[r*0.77,h*0.075,d*0.23],
    [0,h*0.915,d*0.60],'foil_silver');
  k.emblem([0,0,d*0.12],r*0.36,cap);
  k.line('Braided output lead',[[0,h*0.91,d*0.69],[r*0.42,h*0.88,d*0.63],
    [r*0.57,h*0.77,d*0.47],[r*0.40,h*0.73,d*0.35]],r*0.04);
}

function fuelCell(k,h,r,d) {
  backplate(k,h,r*2,d,0.16);
  k.plate('Electrolyte stack volume',[r*1.53,h*0.56,d*0.49],[0,h*0.50,d*0.39],gold);
  for (let i = 0; i < 7; i++) {
    k.plate('Stack separator plate',[r*1.71,h*0.039,d*0.55],
      [0,h*(0.30+0.065*i),d*0.42],i === 0 || i === 6 ? dark : alu);
  }
  for (const x of [-1,1]) {
    k.cylinder('Manifold tie rod',[x*r*0.78,h*0.23,d*0.66],
      [x*r*0.78,h*0.77,d*0.66],r*0.053,steel,24);
    k.line('Stack manifold return',[[x*r*0.43,h*0.22,d*0.57],
      [x*r*0.52,h*0.31,d*0.79],[x*r*0.52,h*0.65,d*0.79],[x*r*0.43,h*0.78,d*0.57]],
    r*0.059,steel);
  }
  k.plate('Lower liquid manifold',[r*1.35,h*0.11,d*0.39],[0,h*0.218,d*0.49],dark);
  const top = k.plate('Upper interface manifold',[r*1.35,h*0.12,d*0.45],[0,h*0.783,d*0.61],alu);
  k.emblem([0,0,d*0.232],r*0.42,top);
  k.cylinder('Dry-break service port',[0,h*0.72,d*0.77],[0,h*0.72,d],r*0.18,steel,24);
}

function nozzle(k,name,base,axis,r,length,compact) {
  const node = k.group(k.root,name,base);
  if (axis === 'forward') node.rotation.x = Math.PI/2;
  if (axis === 'down') node.rotation.x = Math.PI;
  const profile = [
    [0.32*r,0],[0.40*r,0.11*length],[0.39*r,0.25*length],[0.51*r,0.46*length],
    [0.70*r,0.68*length],[0.90*r,0.88*length],[r,length],
    [0.89*r,length],[0.79*r,0.88*length],[0.59*r,0.68*length],
    [0.40*r,0.47*length],[0.27*r,0.23*length],[0.22*r,0.06*length],
    [0.32*r,0],
  ];
  const bell = compact ? [profile[1],profile[3],profile[6],profile[7],
    profile[9],profile[11],profile[1]] : profile;
  k.lathe('Thin-wall thruster bell',bell,'heat_metal',{sides:48,parent:node});
  k.cylinder('Bell throat seat',[0,-length*0.16,0],[0,length*0.13,0],r*0.46,steel,compact ? 12 : 24,
    undefined,node);
}

function rcs(k,h,r,d,straight) {
  backplate(k,h,r*2,d,0.19);
  const base = k.plate('Machined valve block',[r*1.48,h*(straight ? 0.60 : 0.45),d*0.48],
    [0,h*0.50,d*0.39],alu);
  k.emblem([0,0,d*0.25],r*0.47,base);
  nozzle(k,'Forward translation thruster',[0,h*0.51,d*0.59],'forward',r*(straight ? 0.78 : 0.54),d*0.41,!straight);
  if (!straight) {
    nozzle(k,'Upper translation thruster',[0,h*0.675,d*0.48],'up',r*0.46,h*0.285,true);
    nozzle(k,'Lower translation thruster',[0,h*0.325,d*0.48],'down',r*0.46,h*0.285,true);
  }
  for (const x of [-1,1]) {
    k.cylinder('Check valve cap',[r*x*0.55,h*0.425,d*0.52],
      [r*x*0.82,h*0.425,d*0.52],r*0.14,dark,12);
    k.line('Manifold pigtail',[[r*x*0.53,h*0.29,d*0.27],
      [r*x*0.70,h*0.36,d*0.40],[r*x*0.62,h*0.425,d*0.48]],r*0.041);
  }
}

function antenna(k,h,r,d) {
  k.plate('Spar mounting shoe',[r*2,h*0.25,d*0.66],[0,h*0.125,d*0.33],alu);
  k.plate('Coax tuning enclosure',[r*1.50,h*0.18,d*0.56],[0,h*0.14,d*0.72],gold);
  const z = d*0.71;
  k.cylinder('Coaxial feed insulator',[0,h*0.16,z],[0,h*0.285,z],r*0.49,dark);
  k.cylinder('Threaded whip base',[0,h*0.25,z],[0,h*0.35,z],r*0.29,steel,24);
  k.cylinder('Tapered whip radiator',[0,h*0.32,z],[r*0.39,h,z],r*0.116,steel,48,r*0.045);
  k.line('Coax strain relief',[[r*0.25,h*0.11,d*0.56],[r*0.57,h*0.18,d*0.68],
    [r*0.43,h*0.245,d*0.77],[r*0.17,h*0.255,z]],r*0.054);
  k.emblem([0,h*0.105,d*0.998],r*0.66);
}

function dish(k,h,r,d,small) {
  const y = h/2, aperture = h/2, aspect = r/aperture;
  backplate(k,h,r*1.31,d,0.12,false);
  k.plate('Reflector mounting yoke',[r*1.46,h*0.16,d*0.37],[0,y,d*0.25],alu);
  k.cylinder('Reflector center hub',[0,y,d*0.37],[0,y,d*0.54],r*0.29,dark);
  const surface = (t) => d*(0.57+0.24*t*t);
  const front = Array.from({length:6},(_,i) => {
    const t = i/5;
    return [aperture*t,surface(t)];
  });
  const back = front.map(([p,z]) => [p,z-d*0.021]);
  const bowl = k.lathe('Stamped elliptical reflector',[...back,...front.reverse()],
    small ? alu : 'foil_silver',{aspect});
  bowl.position.y = y;
  bowl.rotation.x = Math.PI/2;
  const rim = k.ring('Crimped reflector rim',aperture*0.979,aperture,d*0.804,d*0.825,alu,{aspect});
  rim.rotation.x = Math.PI/2;
  rim.position.y = y;
  for (const a of [TAU/4,TAU*0.58,TAU*0.92]) {
    const px = r*Math.sin(a), py = aperture*Math.cos(a);
    k.cylinder('Feed support stay',[px*0.90,y+py*0.90,surface(0.90)-d*0.003],
      [px*0.12,y+py*0.12,d*0.944],r*(small ? 0.028 : 0.024),dark,12);
  }
  k.cylinder('Feed horn and dielectric cap',[0,y,d*0.914],[0,y,d],r*0.15,'paint_a',24,r*0.20);
  k.emblem([0,y+h*0.25,surface(0.50)+d*0.005],r*0.20);
}

function thermometer(k,h,r,d) {
  backplate(k,h,r*2,d,0.26);
  k.plate('Bridge electronics enclosure',[r*1.47,h*0.28,d*0.64],[0,h*0.24,d*0.67],gold);
  k.plate('Folded probe guard',[r*1.49,h*0.13,d*0.64],[0,h*0.82,d*0.46],alu);
  k.cylinder('Titanium sensing tube',[0,h*0.33,d*0.71],[0,h*0.87,d*0.71],r*0.23,steel);
  k.cylinder('Ceramic probe bead',[0,h*0.87,d*0.71],[0,h*0.927,d*0.71],r*0.29,'paint_a',24);
  for (const x of [-1,1]) k.box('Radiation guard rib',[r*0.17,h*0.48,d*0.18],
    [r*x*0.62,h*0.63,d*0.67],alu);
  k.emblem([0,h*0.24,d*0.989],r*0.71);
}

function barometer(k,h,r,d) {
  backplate(k,h,r*2,d,0.19);
  k.plate('Pressure transducer manifold',[r*1.66,h*0.68,d*0.52],[0,h*0.51,d*0.41],gold);
  k.cylinder('Reference diaphragm seat',[0,h*0.57,d*0.58],[0,h*0.57,d*0.83],r*0.72,alu);
  for (const x of [-0.28,0,0.28]) {
    const port = k.ring('Static pressure tap',r*0.081,r*0.13,d*0.79,d,steel,{sides:16});
    port.rotation.x = Math.PI/2;
    port.position.set(r*x,h*0.57,0);
    k.cylinder('Recessed dust screen',[r*x,h*0.57,d*0.84],[r*x,h*0.57,d*0.89],r*0.087,dark,16);
  }
  k.emblem([0,h*0.26,d*0.676],r*0.55);
}

function quake(k,h,r,d) {
  backplate(k,h,r*1.30,d,0.14);
  k.plate('Damped sensor vault',[r*1.26,h*0.55,d*0.51],[0,h*0.53,d*0.39],gold);
  const pan = k.plate('Chamfered ground shoe',[r*2,h*0.14,d*0.88],
    [0,h*0.095,d*0.56],alu);
  k.emblem([0,0,d*0.439],r*0.69,pan);
  for (const x of [-1,1]) {
    k.plate('Isolation flexure',[r*0.27,h*0.58,d*0.57],[r*x*0.69,h*0.48,d*0.49],dark).rotation.z = x*0.15;
    k.cylinder('Sensor preload screw',[r*x*0.51,h*0.72,d*0.61],
      [r*x*0.51,h*0.83,d*0.61],r*0.16,steel,16);
    k.box('Elastomer shock pad',[r*0.36,h*0.045,d*0.13],[r*x*0.67,h*0.172,d*0.75],'rubber');
  }
  k.plate('Bubble level surround',[r*0.67,h*0.13,d*0.18],[0,h*0.55,d*0.68],alu);
  k.plate('Level window',[r*0.43,h*0.083,d*0.049],[0,h*0.55,d*0.78],'glass');
}

function grav(k,h,r,d) {
  backplate(k,h,r*2,d,0.15);
  const z = d-r*0.78;
  k.cylinder('Shielded gravimeter can',[0,h*0.15,z],[0,h*0.87,z],r*0.73,gold);
  for (const y of [0.18,0.82]) {
    k.ring('Suspension annulus',r*0.72,r*0.92,h*(y-0.035),h*(y+0.035),alu,{sides:24})
      .position.z = z-r*0.14;
  }
  for (const x of [-1,1]) {
    k.plate('Parallel suspension link',[r*0.17,h*0.67,d*0.15],[x*r*0.85,h*0.50,z-r*0.14],alu);
  }
  k.plate('Sensor readout bulkhead',[r*0.91,h*0.27,d*0.12],[0,h*0.51,d*0.91],dark);
  k.plate('Readout window',[r*0.58,h*0.14,d*0.064],[0,h*0.53,d*0.968],'glass');
  k.emblem([0,h*0.415,d*0.971],r*0.55);
}

function culture(k,h,r,d) {
  backplate(k,h,r*2,d,0.13);
  const z = d*0.55, jar = Math.min(r*0.76,d*0.36);
  k.cylinder('Clear culture vessel',[0,h*0.21,z],[0,h*0.80,z],jar,'glass');
  k.cylinder('Specimen substrate tray',[0,h*0.24,z],[0,h*0.30,z],jar*0.82,dark,24);
  const clumps = [[-0.30,-0.25,0.30],[0.33,-0.14,0.26],[-0.12,0.30,0.40],[0.36,0.30,0.21]];
  for (const [x,offset,size] of clumps) {
    const bed = k.lathe('Irregular moss sample',[ [0,h*0.29],[jar*size,h*0.30],
      [jar*size*0.87,h*(0.32+size*0.12)],[0,h*(0.34+size*0.12)] ],'fabric',{sides:9});
    bed.position.x = x*jar;
    bed.position.z = z+offset*jar;
  }
  for (const y of [0.20,0.81]) k.cylinder('Threaded culture lid',[0,h*(y-0.048),z],
    [0,h*(y+0.048),z],jar*1.10,alu);
  for (const x of [-1,1]) {
    k.plate('Vessel shock cage',[r*0.13,h*0.70,d*0.22],[x*r*0.84,h/2,d*0.52],alu);
  }
  k.plate('Upper thermal regulator',[r*0.98,h*0.14,d*0.24],[0,h*0.81,d*0.88],gold);
  k.emblem([0,h*0.81,d*0.997],r*0.50);
}

function optics(k,h,r,d,variant) {
  const camera = variant === 'camera', flood = variant === 'flood', y = h*(camera ? 0.55 : 0.52);
  backplate(k,h,r*2,d,0.18);
  k.plate(camera ? 'Calibrated imager housing' : 'Lamp heat sink casting',
    [r*(camera ? 1.77 : 1.88),h*(flood ? 0.79 : 0.66),d*0.55],
    [0,y,d*0.42],camera ? gold : alu);
  if (flood) {
    k.plate('Wide rectangular reflector',[r*1.77,h*0.55,d*0.38],[0,y,d*0.81],dark);
    k.plate('Frosted floodlight face',[r*1.61,h*0.44,d*0.085],[0,y,d*0.9575],'light');
    for (const x of [-1,1]) k.box('Lens keeper',[r*0.10,h*0.54,d*0.058],
      [x*r*0.83,y,d*0.965],alu);
  } else {
    const lensR = r*(camera ? 0.76 : 0.90);
    const barrel = k.ring('Machined optical barrel',lensR*0.73,lensR,d*0.58,d,alu);
    barrel.rotation.x = Math.PI/2;
    barrel.position.y = y;
    k.cylinder(camera ? 'Objective glass' : 'Spotlight emitter',[0,y,d*0.89],
      [0,y,d*0.964],lensR*0.75,camera ? 'glass' : 'light');
    if (camera) {
      k.cylinder('Dark focal plane',[0,y,d*0.85],[0,y,d*0.89],lensR*0.67,dark,24);
      k.line('Camera loom',[[r*0.50,h*0.25,d*0.45],[r*0.82,h*0.32,d*0.58],
        [r*0.81,h*0.71,d*0.59],[r*0.58,h*0.77,d*0.53]],r*0.044);
    }
  }
  for (const level of [0.27,0.73]) k.box('Transverse thermal fin',[r*1.92,h*0.038,d*0.40],
    [0,h*level,d*0.60],dark);
  k.emblem([0,h*0.192,d*0.696],Math.min(r*0.59,h*0.11));
}

function define(title, factory) {
  return (T, data, r0 = data.r0, r1 = data.r1) => {
    const k = toolkit(T,title);
    factory(k,data,r0,r1);
    return k.root;
  };
}

export const parts = {
  probe: define('螢石・稜庭探測核心',(k,d,a,b) => avionics(k,d.h,a,b,'probe')),
  cube: define('螢石・角格微型核心',(k,d) => cube(k,d.h,d.box)),
  core: define('螢石・回弦節電腦',(k,d,a,b) => avionics(k,d.h,a,b,'core')),
  hex: define('螢石・六棱匣核心',(k,d,a,b) => avionics(k,d.h,a,b,'hex')),
  orb: define('螢石・環珠核心',(k,d,a,b) => orb(k,d.h,a,b)),
  coreL: define('螢石・寬庭導引環',(k,d,a,b) => avionics(k,d.h,a,b,'coreL')),
  tankS0: define('螢石・短汐燃料艙',(k,d,a,b) => tank(k,d.h,a,b,'short')),
  tankS: define('螢石・中汐燃料艙',(k,d,a,b) => tank(k,d.h,a,b,'medium')),
  tankS2: define('螢石・長汐燃料艙',(k,d,a,b) => tank(k,d.h,a,b,'long')),
  ball: define('螢石・弧滴側掛罐',(k,d,r) => sideTank(k,d.h,r,d.depth ?? r*2.12,'ball')),
  donut: define('螢石・低汐環艙',(k,d,a,b) => donut(k,d.h,a,b)),
  mono: define('螢石・銀井單劑艙',(k,d,a,b) => tank(k,d.h,a,b,'mono')),
  monoS: define('螢石・銀筒側掛罐',(k,d,r) => sideTank(k,d.h,r,d.depth,'monoS')),
  pill: define('螢石・雙箍長罐',(k,d,r) => sideTank(k,d.h,r,d.depth ?? r*2.16,'pill')),
  monoL: define('螢石・寬井單劑艙',(k,d,a,b) => tank(k,d.h,a,b,'monoL')),
  wheel: define('螢石・衡弦飛輪',(k,d,a,b) => wheel(k,d.h,a,b)),
  panelS: define('螢石・光磚固定板',(k,d,r) => solar(k,d.h,r,d.depth,'fixed')),
  panelL: define('螢石・一折光翼',(k,d,r) => solar(k,d.h,r,d.depth,'single')),
  panelX: define('螢石・續折光翼',(k,d,r) => solar(k,d.h,r,d.depth,'extended')),
  bat: define('螢石・簇匣電池艙',(k,d,a,b) => batteryRing(k,d.h,a,b,false)),
  batS: define('螢石・薄匣側掛電池',(k,d,r) => pack(k,d.h,r,d.depth,false)),
  rtg: define('螢石・曉脊熱電柱',(k,d,r) => rtg(k,d.h,r,d.depth)),
  cell: define('螢石・疊閘燃料電池',(k,d,r) => fuelCell(k,d.h,r,d.depth)),
  rcs: define('螢石・三向閥組',(k,d,r) => rcs(k,d.h,r,d.depth,false)),
  antS: define('螢石・細弧鞭天線',(k,d,r) => antenna(k,d.h,r,d.depth)),
  dish: define('螢石・深橢反射天線',(k,d,r) => dish(k,d.h,r,d.depth,false)),
  temp: define('螢石・護針溫度計',(k,d,r) => thermometer(k,d.h,r,d.depth)),
  baro: define('螢石・三孔氣壓計',(k,d,r) => barometer(k,d.h,r,d.depth)),
  quake: define('螢石・沉靴地震儀',(k,d,r) => quake(k,d.h,r,d.depth)),
  grav: define('螢石・垂準重力儀',(k,d,r) => grav(k,d.h,r,d.depth)),
  goo: define('螢石・青坪培養瓶',(k,d,r) => culture(k,d.h,r,d.depth)),
  cam: define('螢石・束野測繪相機',(k,d,r) => optics(k,d.h,r,d.depth,'camera')),
  lamp: define('螢石・聚瞳探照燈',(k,d,r) => optics(k,d.h,r,d.depth,'spot')),
  batL: define('螢石・長列電池艙',(k,d,a,b) => batteryRing(k,d.h,a,b,true)),
  batM: define('螢石・厚匣側掛電池',(k,d,r) => pack(k,d.h,r,d.depth,true)),
  panelM: define('螢石・並列光翼',(k,d,r) => solar(k,d.h,r,d.depth,'twin')),
  dishS: define('螢石・淺橢反射天線',(k,d,r) => dish(k,d.h,r,d.depth,true)),
  rcsL: define('螢石・單軸閥組',(k,d,r) => rcs(k,d.h,r,d.depth,true)),
  lampL: define('螢石・展窗泛光燈',(k,d,r) => optics(k,d.h,r,d.depth,'flood')),
};
