// Fixed, metre-scale surface formations. The ground datum is y = 0.
const materialsByThree = new WeakMap();
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;

function joinRings(faces, lower, upper, row) {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length;
    if ((row + i) % 2 === 0) {
      faces.push([lower[i], upper[i], upper[j]], [lower[i], upper[j], lower[j]]);
    } else {
      faces.push([lower[i], upper[i], lower[j]], [lower[j], upper[i], upper[j]]);
    }
  }
}

function sweep(body, rows) {
  const rings = rows.map(({ rim }) => rim.map((point) => body.points.push(point) - 1));
  for (let row = 1; row < rows.length; row++) {
    joinRings(body.faces, rings[row - 1], rings[row], row);
  }
  const last = rings.length - 1;
  const bottom = body.points.push(rows[0].center) - 1;
  const top = body.points.push(rows[last].center) - 1;
  for (let i = 0; i < rings[0].length; i++) {
    const j = (i + 1) % rings[0].length;
    body.faces.push([bottom, rings[0][i], rings[0][j]], [top, rings[last][j], rings[last][i]]);
  }
}

function subdivide(knots, steps) {
  const samples = [knots[0]];
  for (let i = 1; i < knots.length; i++) {
    for (let j = 1; j <= steps; j++) {
      const dimensions = Math.max(knots[i - 1].length, knots[i].length);
      samples.push(Array.from({ length: dimensions }, (_, k) =>
        mix(knots[i - 1][k] ?? 0, knots[i][k] ?? 0, j / steps)));
    }
  }
  return samples;
}

function chippedRim(outline, divisions, phase) {
  return outline.flatMap(([x, z], i) => {
    const [nextX, nextZ] = outline[(i + 1) % outline.length];
    return Array.from({ length: divisions }, (_, j) => {
      const t = j / divisions;
      const offset = 0.14 * Math.sin(Math.PI * t) * Math.sin(i * 2.3 + j * 3.1 + phase);
      return [mix(x, nextX, t + offset), mix(z, nextZ, t + offset)];
    });
  });
}

// A profile row is [elevation, X spread, Z spread, X drift, Z drift].
// Rim points run counterclockwise in XZ. The cut and weathering fields are fixed.
function outcrop(body, outline, profile, {
  origin = [0, 0, 0], size, phase, divisions = 3, steps = 1,
  angle = 0, dip = [0, 0], wear = 0.055, scallop = 0.09,
}) {
  const [ox, oy, oz] = origin;
  const [width, height, depth] = size;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const rim = chippedRim(outline, divisions, phase);
  const foot = profile[0][0];
  const benchRise = 0.23 + Math.abs(dip[0]) + Math.abs(dip[1]);
  const rows = subdivide(profile, steps).map(([y, sx, sz, dx = 0, dz = 0]) => {
    const fade = Math.min(1, (y - foot) / benchRise);
    const point = (x, z, lift) => {
      const lx = width * (x + dx), lz = depth * (z + dz);
      return [ox + lx * cosine - lz * sine, oy + height * (y + lift), oz + lx * sine + lz * cosine];
    };
    const center = point(0, 0, 0);
    const edge = rim.map(([x, z], i) => {
      const azimuth = tau * i / rim.length;
      const abrasion = Math.sin(3 * azimuth + 8 * y + phase) * Math.cos(5 * azimuth - 13 * y);
      const cut = Math.max(0, Math.cos(2 * azimuth + 3 * y + phase)) ** 5;
      const pocket = cut * Math.exp(-((y - 0.46 - 0.18 * Math.sin(azimuth + phase)) ** 2) / 0.025);
      const radius = 1 + wear * abrasion - scallop * pocket;
      const bedding = dip[0] * x + dip[1] * z + wear * 0.45 * Math.sin(3 * azimuth + phase);
      return point(x * sx * radius, z * sz * radius, bedding * fade);
    });
    return { center, rim: edge };
  });
  sweep(body, rows);
}

const slabA = [[1, 0.09], [0.57, 0.69], [-0.39, 0.84], [-0.9, 0.35], [-0.79, -0.47],
  [-0.28, -0.76], [0.46, -0.66], [0.86, -0.33]];
const slabB = [[0.87, 0.3], [0.08, 0.93], [-0.49, 0.66], [-0.96, 0.12], [-0.66, -0.61],
  [0.27, -0.87], [0.74, -0.51]];
const slabC = [[0.98, 0.02], [0.46, 0.79], [-0.48, 0.65], [-0.75, 0.32], [-0.96, -0.17],
  [-0.46, -0.7], [0.43, -0.77], [0.68, -0.36]];
const blade = [[0.98, -0.12], [0.58, 0.63], [-0.48, 0.79], [-0.83, 0.12], [-0.58, -0.67], [0.22, -0.49]];
const wedge = [[0.86, 0.08], [0.13, 0.88], [-0.77, 0.43], [-0.61, -0.32], [0.29, -0.76]];
const joint = [[0.91, 0.16], [0.36, 0.85], [-0.62, 0.64], [-0.9, -0.11], [-0.35, -0.81], [0.59, -0.62]];
const brokenJoint = [[0.88, 0.15], [0.36, 0.79], [-0.25, 0.69], [-0.82, 0.36], [-0.76, -0.46],
  [-0.04, -0.85], [0.68, -0.51]];

function rustA(body) {
  outcrop(body, slabA, [
    [-0.15, 0.91, 0.96], [0.03, 1.04, 0.99], [0.16, 1.02, 0.98, -0.06],
    [0.21, 0.88, 0.93, -0.05], [0.39, 0.94, 0.99], [0.47, 0.9, 0.98, 0.05],
    [0.54, 1.01, 0.94, 0.1], [0.71, 0.91, 0.83, 0.11], [0.9, 0.72, 0.7, 0.02],
    [0.98, 0.48, 0.57, -0.08, -0.07],
  ], { size: [0.97, 1, 0.59], phase: 0.4, dip: [0.07, -0.1], scallop: 0.18 });
}

function rustB(body) {
  outcrop(body, slabB, [
    [-0.15, 0.89, 0.92], [0.05, 0.98, 1.07], [0.2, 1, 0.94, -0.04],
    [0.26, 0.94, 0.83, -0.07], [0.4, 0.8, 0.8, -0.1], [0.48, 0.86, 0.9, -0.17],
    [0.62, 0.7, 0.78, -0.24, 0.05], [0.69, 0.67, 0.7, -0.29, 0.09],
    [0.78, 0.63, 0.7, -0.31, 0.11], [1, 0.34, 0.53, -0.36, 0.15],
  ], { size: [0.73, 1, 0.84], phase: 2.6, dip: [-0.13, 0.045], wear: 0.075 });
}

function rustC(body) {
  outcrop(body, slabC, [
    [-0.15, 0.92, 0.95], [0.07, 1.02, 0.96], [0.24, 0.86, 0.83, 0.12],
    [0.32, 0.8, 0.8, 0.17], [0.39, 0.9, 0.87, 0.19], [0.57, 0.72, 0.76, 0.21],
    [0.65, 0.64, 0.61, 0.23], [0.74, 0.68, 0.66, 0.3], [0.89, 0.52, 0.55, 0.34, -0.12],
    [1, 0.44, 0.36, 0.46, -0.2],
  ], { size: [1.08, 1, 0.43], phase: 4.1, dip: [0.12, 0.06], angle: 0.33, scallop: 0.16 });
}

const splinter = [
  [-0.15, 0.88, 0.92], [0, 0.99, 1.04], [0.15, 1, 0.92], [0.31, 0.89, 0.78, 0.08, -0.03],
  [0.5, 0.72, 0.61, 0.18, -0.09], [0.68, 0.61, 0.47, 0.27, -0.18],
  [0.84, 0.42, 0.28, 0.42, -0.21], [0.98, 0.18, 0.11, 0.55, -0.22],
  [1, 0.046, 0.046, 0.6, -0.21],
];
const shearPlate = [
  [-0.15, 0.71, 0.82], [0.02, 0.93, 0.97], [0.2, 1, 0.91, 0.12], [0.35, 0.96, 0.82, 0.23],
  [0.46, 0.87, 0.71, 0.34, -0.02], [0.64, 0.77, 0.6, 0.44, -0.06],
  [0.83, 0.59, 0.43, 0.58, -0.11], [0.96, 0.51, 0.15, 0.67, -0.16],
  [1, 0.25, 0.053, 0.82, -0.19],
];
const cleavedIce = [
  [-0.15, 0.9, 0.85], [0.03, 1, 0.99], [0.18, 0.92, 0.93, -0.03],
  [0.31, 0.79, 0.93, -0.12], [0.39, 0.83, 0.84, -0.17], [0.55, 0.7, 0.77, -0.18, 0.06],
  [0.71, 0.61, 0.68, -0.23, 0.12], [0.87, 0.4, 0.44, -0.27, 0.23],
  [1, 0.21, 0.09, -0.41, 0.28],
];

function iceA(body) {
  outcrop(body, wedge, splinter, {
    size: [0.51, 1, 0.45], phase: 0.6, divisions: 4, dip: [0.015, -0.04], wear: 0.025, scallop: 0.09,
  });
}

function iceB(body) {
  outcrop(body, blade, [
    [-0.15, 0.65, 0.76], [0.045, 0.9, 0.94], [0.18, 0.95, 0.91, 0.09],
    [0.3, 0.88, 0.77, 0.13], [0.43, 1.01, 0.68, 0.21, 0.03],
    [0.66, 0.96, 0.57, 0.23, 0.1], [0.81, 0.84, 0.34, 0.26, 0.13],
    [0.91, 0.86, 0.17, 0.28, 0.17], [1, 0.73, 0.044, 0.33, 0.15],
  ], {
    size: [0.83, 1, 0.135], phase: 2, angle: -0.27, dip: [0.29, -0.045], wear: 0.024, scallop: 0.08,
  });
}

function iceC(body) {
  outcrop(body, blade, cleavedIce, {
    size: [0.58, 1, 0.52], phase: 4.4, angle: 0.56, dip: [-0.15, -0.1], wear: 0.042, scallop: 0.15,
  });
}

function rimeA(body) {
  outcrop(body, slabC, [
    [-0.15, 0.82, 0.85], [0.01, 0.95, 0.92], [0.13, 1, 0.96, 0.03],
    [0.27, 1.04, 0.98, 0.04], [0.42, 0.96, 0.99, -0.03], [0.56, 0.86, 0.91, -0.05],
    [0.73, 0.77, 0.88, -0.11, -0.03], [0.86, 0.55, 0.73, -0.17, -0.09],
    [0.94, 0.36, 0.47, -0.19, -0.12], [1, 0.23, 0.28, -0.23, -0.1],
  ], { size: [0.88, 1, 0.57], phase: 3.8, dip: [-0.08, 0.08], wear: 0.047, scallop: 0.14 });
}

const column = [
  [-0.15, 0.98, 1.03], [0.02, 1, 1], [0.18, 0.97, 0.97], [0.35, 0.96, 0.93, 0.028],
  [0.42, 0.89, 0.87, 0.035], [0.46, 0.94, 0.91, 0.044], [0.68, 0.89, 0.9, 0.06, -0.04],
  [0.8, 0.86, 0.84, 0.09, -0.06], [0.94, 0.73, 0.8, 0.13, -0.07],
  [1, 0.63, 0.71, 0.11, -0.08],
];
const snappedColumn = [
  [-0.15, 0.9, 0.94], [0.02, 0.98, 1.04], [0.16, 1, 1, 0.035], [0.31, 0.89, 0.92, 0.07],
  [0.43, 0.96, 0.84, 0.11], [0.5, 0.9, 0.83, 0.13], [0.65, 0.82, 0.74, 0.2, -0.07],
  [0.79, 0.78, 0.68, 0.27, -0.08], [0.9, 0.68, 0.63, 0.3, -0.09],
  [1, 0.45, 0.49, 0.44, -0.2],
];

function basA(body) {
  outcrop(body, joint, column, {
    size: [0.53, 1, 0.48], phase: 1.8, angle: 0.2, dip: [-0.06, 0.06], wear: 0.023, scallop: 0.11,
  });
}

function basB(body) {
  outcrop(body, brokenJoint, snappedColumn, {
    size: [0.72, 1, 0.51], phase: 4.3, angle: -0.23, dip: [-0.16, 0.13], wear: 0.033, scallop: 0.12,
  });
}

function rustArch(body) {
  // Cross sections rise through a narrow left pier, a low skewed span and a slumped right buttress.
  // Each station gives X, Y, Z, radial thickness and separate front/back depths.
  const stations = subdivide([
    [-11.5, -2.7, 0.8, 3.52, 3.7, 4.3], [-11.3, 0, 0.65, 3.7, 3.5, 4.2],
    [-11.2, 2.8, 0.6, 3.05, 3.3, 3.6], [-11.5, 4.8, 0.55, 2.65, 2.8, 3.3],
    [-11.1, 6.3, 0.1, 2.85, 2.7, 3.1], [-10.7, 8.7, -0.4, 2.4, 2.5, 2.7],
    [-9.9, 11.2, -0.6, 2.25, 2.25, 2.6], [-8.35, 13.6, -0.74, 2.45, 2.65, 2.3],
    [-6.3, 15, -0.85, 2.36, 2.3, 2.1], [-3.7, 15.5, -1.1, 1.97, 2.1, 1.6],
    [-1.55, 15.23, -1, 1.58, 1.65, 1.4], [0.95, 14.85, -0.5, 1.85, 1.4, 1.7],
    [3.45, 13.65, 0.22, 2.15, 1.9, 2.05], [5.55, 11.8, 0.83, 2.45, 2.15, 2.5],
    [7.45, 10.1, 1.55, 2.7, 2.75, 2.7], [8.95, 7.5, 1.8, 2.65, 3.1, 2.6],
    [10.2, 5.2, 1.6, 3.15, 3.5, 2.9], [11.45, 3.25, 1.3, 3.5, 3.8, 3.1],
    [11.7, 0.36, 1.15, 3.95, 4.15, 3.95], [11.9, -2.7, 1.1, 3.95, 4.4, 4.55],
  ], 3);
  const count = 36;
  const rows = stations.map(([x, y, z, radius, front, back], i) => {
    const before = stations[Math.max(0, i - 2)];
    const after = stations[Math.min(stations.length - 1, i + 2)];
    const angle = Math.atan2(after[1] - before[1], after[0] - before[0]);
    const flatFoot = Math.min(1, (y + 2.7) / 5);
    const nx = -Math.sin(angle), ny = Math.cos(angle) * flatFoot;
    const rim = Array.from({ length: count }, (_, j) => {
      const u = -tau * j / count;
      const c = Math.cos(u), s = Math.sin(u);
      const elevation = y + radius * c * ny;
      const bed = elevation + 0.084 * x - 0.16 * z + 0.16 * s;
      const ledges = 0.13 * Math.cos(3.2 * bed) + 0.1 * Math.sin(6.1 * bed);
      const abrasion = 0.17 * Math.sin(5 * u + x * 0.54) + 0.11 * Math.cos(9 * u - y * 0.6);
      const pocket = 0.6 * Math.max(0, Math.sin(u + 0.45)) ** 6 * Math.exp(-((x + 2) ** 2) / 31);
      const r = c * (radius + ledges + abrasion - pocket);
      const depth = s >= 0 ? front : back;
      return [x + nx * r, y + ny * r, z + s * (depth + ledges + abrasion - pocket) + 0.25 * c];
    });
    return { center: [x, y, z], rim };
  });
  sweep(body, rows);
}

function rustTower(body) {
  const flank = [[1, -0.07], [0.71, 0.54], [0.24, 0.66], [-0.2, 0.96], [-0.75, 0.5],
    [-0.96, 0.23], [-0.69, -0.31], [-0.4, -0.81], [0.11, -0.69], [0.69, -0.58]];
  outcrop(body, flank, [
    [-0.15, 1.04, 1.07], [0.006, 1.02, 1.01], [0.08, 0.94, 0.9], [0.13, 0.84, 0.87, -0.09],
    [0.19, 0.71, 0.74, -0.12, 0.04], [0.22, 0.67, 0.7, -0.18, 0.03],
    [0.25, 0.68, 0.71, -0.18, 0.04], [0.29, 0.55, 0.67, -0.21, 0.06],
    [0.34, 0.55, 0.61, -0.24, 0.04], [0.35, 0.62, 0.64, -0.21, 0.02],
    [0.39, 0.61, 0.64, -0.19], [0.44, 0.5, 0.53, -0.2, -0.03],
    [0.53, 0.45, 0.47, -0.16, -0.08], [0.55, 0.49, 0.52, -0.13, -0.09],
    [0.6, 0.48, 0.48, -0.1, -0.11], [0.64, 0.41, 0.42, -0.08, -0.13],
    [0.69, 0.4, 0.4, -0.07, -0.17], [0.71, 0.51, 0.47, -0.025, -0.18],
    [0.75, 0.52, 0.45, 0, -0.2], [0.8, 0.42, 0.39, -0.07, -0.21],
    [0.875, 0.44, 0.32, -0.105, -0.26], [0.89, 0.46, 0.34, -0.115, -0.27],
    [0.94, 0.42, 0.32, -0.15, -0.28], [0.98, 0.36, 0.27, -0.19, -0.29],
    [1, 0.31, 0.21, -0.2, -0.32],
  ], { size: [11, 40, 8.8], phase: 1.3, divisions: 5, steps: 2, dip: [-0.046, 0.025],
    wear: 0.047, scallop: 0.22 });
}

const breccia = [
  [-0.15, 0.96, 0.99], [0.04, 1.03, 1.03, -0.01], [0.23, 1, 1, 0.04, -0.025],
  [0.39, 0.94, 0.92, 0.025], [0.61, 0.85, 0.86, -0.01, -0.055],
  [0.79, 0.77, 0.69, 0.04, -0.035], [0.9, 0.7, 0.61, 0.07, -0.075],
  [1, 0.58, 0.48, 0.09, -0.025],
];

function iceSpire(body) {
  outcrop(body, slabB, breccia, {
    origin: [0, -4.16, 0], size: [8.8, 6.12, 6.6], phase: 2.2, dip: [0.17, -0.2],
    divisions: 4, wear: 0.086, scallop: 0.19,
  });
  const pinnacles = [
    // Foot X, foot Z, height, width, depth, strike and phase.
    [-3.3, 0.6, 23, 2.8, 2.25, 0.33, 1.1], [0.65, -1.25, 27, 2.7, 2.72, -0.89, 2.8],
    [3.2, 0.1, 16.8, 2.38, 1.85, 0.82, 3.6], [-4.7, -2.65, 14.5, 2.18, 1.64, 1.15, 4.2],
    [1.7, 2.7, 10.2, 2.9, 1.42, -0.5, 5.1], [4.6, -2.25, 12.7, 2.18, 1.85, -0.28, 0.92],
    [-1.55, 3.1, 7.6, 2.2, 1.2, 0.68, 2.6],
  ];
  pinnacles.forEach(([x, z, height, width, depth, angle, phase], i) => {
    const profile = [splinter, cleavedIce, shearPlate][i % 3];
    outcrop(body, i % 2 === 0 ? blade : wedge, profile, {
      origin: [x, -0.9, z], size: [width, height, depth], angle, phase, divisions: 3, steps: 2,
      dip: [0.075 * Math.cos(phase), -0.093], wear: 0.042, scallop: 0.18,
    });
  });
}

function iceRidge(body) {
  const pressureToe = [[1, 0.05], [0.83, 0.67], [0.49, 0.57], [0.26, 0.97], [-0.04, 0.81],
    [-0.34, 0.72], [-0.69, 0.59], [-0.96, 0.31], [-0.82, -0.42], [-0.55, -0.5],
    [-0.21, -0.81], [0.18, -0.65], [0.49, -0.73], [0.79, -0.38]];
  outcrop(body, pressureToe, [
    [-0.15, 0.81, 0.87], [0.04, 0.86, 0.92], [0.23, 0.88, 0.94, 0.018, -0.025],
    [0.39, 0.94, 0.92, 0.025], [0.61, 0.85, 0.86, -0.01, -0.055],
    [0.79, 0.77, 0.69, 0.04, -0.035], [0.9, 0.7, 0.61, 0.07, -0.075],
    [1, 0.58, 0.48, 0.09, -0.025],
  ], {
    origin: [0, -1.64, 0], size: [19.8, 4.6, 5.4], phase: 0.95, divisions: 3,
    dip: [-0.25, -0.43], wear: 0.07, scallop: 0.16,
  });
  const rafts = [
    [-15.3, -0.3, 4.1, 3.3, 2.15, -0.55, 1.1], [-11.3, 1, 6.05, 3.9, 1.53, -0.73, 2.2],
    [-8.1, -1.8, 5.5, 3.7, 1.88, -0.29, 3.3], [-5, 0.37, 7.5, 4.34, 1.81, -0.59, 3.9],
    [-0.7, -1.65, 9.2, 3.6, 2.35, -0.86, 4.3], [2.6, 0.9, 8.35, 3.75, 2.2, -0.63, 5.4],
    [6.6, -1.7, 4.9, 3.2, 1.8, -0.46, 0.5], [9.65, -0.5, 6.9, 3.57, 1.5, -0.91, 1.5],
    [12.55, 0.53, 5.8, 3.1, 1.56, -0.8, 2.7], [15.5, 0.05, 3.9, 2.91, 1.41, -0.52, 3.3],
  ];
  rafts.forEach(([x, z, height, width, depth, angle, phase], i) => {
    outcrop(body, i % 3 === 1 ? wedge : blade, i % 4 === 0 ? cleavedIce : shearPlate, {
      origin: [x, -0.58, z], size: [width, height, depth], phase, angle, divisions: 3, steps: 1,
      dip: [0.14 + 0.06 * Math.sin(phase), 0.22], wear: 0.047, scallop: 0.13,
    });
  });
}

function basStack(body) {
  const platform = [
    [-0.15, 1.03, 1.03], [0.02, 1.04, 1], [0.11, 0.94, 0.93, -0.035],
    [0.32, 0.94, 0.93, -0.09], [0.47, 0.78, 0.81, -0.06], [0.54, 0.9, 0.92, -0.065],
    [0.68, 0.87, 0.9, -0.085], [0.81, 0.74, 0.83, -0.09], [1, 0.62, 0.63, -0.1, 0.13],
  ];
  outcrop(body, slabC, platform, {
    origin: [0, -2.9, 0], size: [8.7, 10.7, 6.9], phase: 4.2, divisions: 4, steps: 2,
    dip: [-0.15, -0.13], wear: 0.075, scallop: 0.23,
  });
  const pillars = [
    [-3.95, -1.3, 24.2, 2.9, 2.78, -0.18, 2.1], [-0.05, -1.7, 31.7, 3.05, 3.1, 0.14, 1.4],
    [2.93, -0.55, 28.2, 2.45, 2.7, 0.28, 5.1], [5.0, 1.09, 17.6, 2.17, 2.1, 0.2, 4.2],
    [-3.7, 2.0, 20.5, 2.65, 2.34, 0.02, 0.3], [-0.13, 2.37, 24.9, 2.53, 2.15, -0.07, 2.9],
    [2.73, 2.05, 21, 2.18, 2.6, 0.31, 2.5], [-5.4, -0.02, 13.6, 2.13, 1.98, -0.02, 3.3],
  ];
  pillars.forEach(([x, z, height, width, depth, angle, phase], i) => {
    outcrop(body, i % 3 === 0 ? brokenJoint : joint, i % 3 === 1 ? column : snappedColumn, {
      origin: [x, 0.8, z], size: [width, height, depth], angle, phase, divisions: 3, steps: 1,
      dip: [-0.09 + 0.07 * Math.sin(phase), 0.09 * Math.cos(phase)], wear: 0.032, scallop: 0.21,
    });
  });
}

// Center the buried footprint, then size the visible formation independently of its footing.
function place({ points, faces }, height, width) {
  const bottom = Math.min(...points.map((p) => p[1]));
  const top = Math.max(...points.map((p) => p[1]));
  const feet = points.filter((p) => Math.abs(p[1] - bottom) < 1e-8);
  const center = (axis) => (Math.min(...feet.map((p) => p[axis])) + Math.max(...feet.map((p) => p[axis]))) / 2;
  const x0 = center(0), z0 = center(2);
  for (const p of points) p[1] *= p[1] >= 0 ? height / top : -0.15 * height / bottom;
  let scaleX = 1;
  if (width !== undefined) {
    const exposedX = points.filter((p) => p[1] >= 0).map((p) => p[0]);
    for (const face of faces) {
      for (let i = 0; i < 3; i++) {
        const [x, y] = points[face[i]], [nextX, nextY] = points[face[(i + 1) % 3]];
        if ((y < 0) !== (nextY < 0)) exposedX.push(mix(x, nextX, -y / (nextY - y)));
      }
    }
    scaleX = width / (Math.max(...exposedX) - Math.min(...exposedX));
  }
  for (const p of points) {
    p[0] = (p[0] - x0) * scaleX;
    p[2] -= z0;
  }
}

const crease = { redrock: 0.79, ice: 0.91, frost: 0.57, basalt: 0.9 };

function makeGeometry(T, { points, faces }, finish) {
  const vertices = points.map((p) => new T.Vector3(...p));
  const incident = points.map(() => []);
  const normals = faces.map(([a, b, c], i) => {
    incident[a].push(i);
    incident[b].push(i);
    incident[c].push(i);
    return vertices[b].clone().sub(vertices[a]).cross(vertices[c].clone().sub(vertices[a])).normalize();
  });
  const position = [], normal = [], uv = [];
  const blend = new T.Vector3();
  faces.forEach((face, i) => {
    const n = normals[i];
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    // Dominant-plane charts stay in world metres, even across layer breaks and separate blocks.
    for (const index of face) {
      const [x, y, z] = points[index];
      position.push(x, y, z);
      blend.set(0, 0, 0);
      for (const nearby of incident[index]) {
        if (n.dot(normals[nearby]) >= crease[finish]) blend.add(normals[nearby]);
      }
      normal.push(...blend.normalize().toArray());
      if (ay >= ax && ay >= az) uv.push(x * 0.25, -Math.sign(n.y) * z * 0.25);
      else if (ax >= az) uv.push(-Math.sign(n.x) * z * 0.25, y * 0.25);
      else uv.push(Math.sign(n.z) * x * 0.25, y * 0.25);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function formation(T, id, finish, height, build, width) {
  const body = { points: [], faces: [] };
  build(body);
  place(body, height, width);
  if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
  const materials = materialsByThree.get(T);
  if (!materials.has(finish)) materials.set(finish, new T.MeshStandardMaterial({ name: finish }));
  const group = new T.Group();
  group.name = id;
  const mesh = new T.Mesh(makeGeometry(T, body, finish), materials.get(finish));
  mesh.name = id;
  group.add(mesh);
  return group;
}

export const parts = {
  rustA: (T, d, r0, r1) => formation(T, 'rustA', 'redrock', 1, rustA),
  rustB: (T, d, r0, r1) => formation(T, 'rustB', 'redrock', 1.04, rustB),
  rustC: (T, d, r0, r1) => formation(T, 'rustC', 'redrock', 0.94, rustC),
  iceA: (T, d, r0, r1) => formation(T, 'iceA', 'ice', 1.08, iceA),
  iceB: (T, d, r0, r1) => formation(T, 'iceB', 'ice', 0.96, iceB),
  iceC: (T, d, r0, r1) => formation(T, 'iceC', 'ice', 1.02, iceC),
  rimeA: (T, d, r0, r1) => formation(T, 'rimeA', 'frost', 0.92, rimeA),
  basA: (T, d, r0, r1) => formation(T, 'basA', 'basalt', 1.06, basA),
  basB: (T, d, r0, r1) => formation(T, 'basB', 'basalt', 0.98, basB),
  rustArch: (T, d, r0, r1) => formation(T, 'rustArch', 'redrock', 18, rustArch, 30),
  rustTower: (T, d, r0, r1) => formation(T, 'rustTower', 'redrock', 40, rustTower),
  iceSpire: (T, d, r0, r1) => formation(T, 'iceSpire', 'ice', 25, iceSpire),
  iceRidge: (T, d, r0, r1) => formation(T, 'iceRidge', 'ice', 9, iceRidge, 40),
  basStack: (T, d, r0, r1) => formation(T, 'basStack', 'basalt', 30, basStack),
};
