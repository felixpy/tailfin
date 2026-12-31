import type { DeckFrame } from './deck-frame';
import type { Point } from './spec';

const steelBlue = 0x667583;
const bright = 0xc9d2d6;
const seal = 0x10171d;
const smoke = 0x303d47;
const amber = 0xf5ac36;
const copper = 0xb97549;

function returnRail({ graphite, painted, steel }: DeckFrame, s: number, accent: number) {
  const at = (t: number, h: number, offset = 0): Point => [
    s * (2.884 - 0.748 * t - 0.744 * offset),
    h,
    -10.88 - 0.834 * t + 0.668 * offset,
  ];
  const grip = (t: number) => at(t, 1.068);
  graphite.rod(seal, grip(0.305), grip(0.711), 0.048, 16);
  for (const t of [0.308, 0.708]) {
    steel.rod(bright, grip(t - 0.022), grip(t + 0.022), 0.052);
    painted.rod(amber, grip(t - 0.007), grip(t + 0.007), 0.053);
  }
  for (let i = 0; i < 6; i++) {
    const t = 0.35 + 0.063 * i;
    graphite.rod(smoke, grip(t), grip(t + 0.012), 0.051, 16);
  }
  for (const t of [0.11, 0.873]) {
    steel.rod(steelBlue, grip(t - 0.035), grip(t + 0.035), 0.053);
    steel.rod(bright, at(t, 0.913, 0.043), at(t, 1.052), 0.024);
    graphite.rod(seal, at(t, 0.912, -0.032), at(t, 0.912, 0.046), 0.054);
    steel.rod(bright, at(t, 0.912, 0.042), at(t, 0.912, 0.061), 0.04);
    graphite.rod(smoke, at(t, 0.912, 0.055), at(t, 0.912, 0.065), 0.019, 6);
  }

  for (const y of [0.239, 0.29]) {
    const line = (t: number) => at(t, y, 0.079);
    const path = [
      at(0.015, y + 0.105, 0.068),
      at(0.072, y + 0.106, 0.079),
      at(0.14, y + 0.02, 0.079),
      line(0.21),
      line(0.63),
      at(0.69, y + 0.019, 0.079),
      at(0.741, y + 0.076, 0.079),
      at(0.796, y + 0.083, 0.06),
    ];
    if (y < 0.26) steel.pipe(bright, path, 0.017);
    else painted.pipe(copper, path, 0.015);
    for (const t of [0.25, 0.602]) {
      graphite.rod(seal, line(t - 0.03), line(t + 0.03), 0.023);
      steel.rod(bright, line(t - 0.014), line(t + 0.014), 0.026, 8);
    }
  }
  for (const t of [0.25, 0.602]) {
    steel.beam(steelBlue, at(t - 0.02, 0.231, 0.055), at(t + 0.02, 0.231, 0.055), 0.051, 0.164);
  }
  steel.rod(bright, at(0.045, 0.481, 0.058), at(0.251, 0.185, 0.058), 0.021);
  graphite.rod(smoke, at(0.134, 0.354, 0.058), at(0.251, 0.185, 0.058), 0.034);
  graphite.beam(smoke, at(0, 0.487, 0.071), at(0.085, 0.487, 0.071), 0.1, 0.167, 0.012);
  steel.rod(bright, at(0.054, 0.485, 0.111), at(0.054, 0.485, 0.142), 0.062);
  graphite.rod(seal, at(0.054, 0.485, 0.14), at(0.054, 0.485, 0.147), 0.041);
  steel.rod(steelBlue, at(0.054, 0.485, 0.146), at(0.054, 0.485, 0.159), 0.031, 6);

  graphite.box(smoke, [s * 2.27, 0.35, -11.551], 0.118, 0.228, 0.161, 0.016);
  painted.box(accent, [s * 2.27, 0.35, -11.469], 0.104, 0.077, 0.015);
  for (const y of [0.273, 0.427]) {
    steel.rod(bright, [s * 2.27, y, -11.474], [s * 2.27, y, -11.453], 0.017, 6);
  }
}

function sideHarness({ graphite, steel, painted }: DeckFrame, s: number) {
  const line = (z: number): Point => [s * 2.813, 0.239, z];
  steel.rod(bright, line(-1.745), line(-10.86), 0.017, 8);
  for (let i = 0; i < 6; i++) {
    const z = -2.63 - 1.5 * i;
    steel.box(steelBlue, [s * 2.831, 0.209, z], 0.064, 0.101, 0.041);
    graphite.rod(seal, line(z - 0.044), line(z + 0.044), 0.027, 8);
    for (const edge of [-1, 1]) {
      const join = z + edge * 0.561;
      steel.rod(steelBlue, line(join - 0.048), line(join + 0.048), 0.024, 8);
      painted.rod(amber, line(join - 0.012), line(join + 0.012), 0.025, 8);
    }
  }
}

function socket({ graphite, painted, steel }: DeckFrame, s: number, accent: number) {
  const x = s * 2.136;
  steel.box(steelBlue, [x, 0.176, -11.714], 0.256, 0.061, 0.275, 0.014);
  graphite.box(seal, [x, 0.214, -11.714], 0.212, 0.033, 0.235, 0.01);
  for (const y of [0.279, 0.97]) {
    steel.rod(bright, [x, y, -11.592], [x, y, -11.566], 0.016, 6);
  }
  graphite.box(seal, [x, 1.002, -11.714], 0.224, 0.026, 0.235, 0.009);
  for (const t of [-1, 1]) {
    const z = -11.714 + t * 0.148;
    steel.box(steelBlue, [x, 0.081, z], 0.214, 0.102, 0.071, 0.012);
    for (const dx of [-0.068, 0.068]) {
      steel.rod(bright, [x + dx, 0.081, z], [x + dx, 0.081, z + t * 0.046], 0.021, 6);
    }
  }
  graphite.box(smoke, [x, 0.59, -11.824], 0.138, 0.613, 0.024, 0.012);
  steel.box(steelBlue, [x, 0.59, -11.838], 0.106, 0.541, 0.016);
  for (const y of [0.39, 0.46, 0.53, 0.6, 0.67, 0.74]) {
    graphite.box(seal, [x, y, -11.848], 0.085, 0.023, 0.009);
  }
  painted.box(accent, [x, 0.84, -11.849], 0.112, 0.037, 0.008);
}

function serviceHatch({ graphite, steel, painted }: DeckFrame, s: number, z: number) {
  const x = s * 1.791;
  for (const side of [-1, 1]) {
    steel.box(steelBlue, [x + side * 0.432, 0.004, z], 0.032, 0.01, 0.932);
    steel.box(steelBlue, [x, 0.004, z + side * 0.455], 0.839, 0.01, 0.025);
    const lidX = x + s * side * 0.292;
    for (const dz of [-0.394, 0.394]) {
      const bolt = z + dz;
      graphite.rod(seal, [lidX, 0, bolt], [lidX, 0.008, bolt], 0.026, 8);
      steel.rod(bright, [lidX, 0.007, bolt], [lidX, 0.012, bolt], 0.015, 6);
    }
    const pivotZ = z + side * 0.247;
    const pivotX = x + s * 0.41;
    graphite.box(smoke, [pivotX, 0.009, pivotZ], 0.126, 0.016, 0.174, 0.006);
    steel.rod(bright, [pivotX, 0.026, pivotZ - 0.087], [pivotX, 0.026, pivotZ + 0.087], 0.017, 8);
    graphite.rod(smoke, [pivotX, 0.026, pivotZ - 0.033], [pivotX, 0.026, pivotZ + 0.033], 0.019, 8);
  }
  const catchX = x - s * 0.317;
  graphite.box(seal, [catchX, 0.005, z + 0.052], 0.103, 0.012, 0.266, 0.005);
  steel.box(steelBlue, [catchX, 0.013, z + 0.052], 0.073, 0.009, 0.215);
  painted.box(amber, [catchX, 0.019, z + 0.137], 0.061, 0.007, 0.043);
  for (let i = 0; i < 6; i++) {
    const station = z - 0.126 + i * 0.077;
    graphite.box(seal, [x + s * 0.032, 0.004, station], 0.481, 0.009, 0.046);
    steel.box(steelBlue, [x + s * 0.032, 0.009, station - 0.016], 0.484, 0.01, 0.018);
  }
}

export function airlock(
  { graphite, painted, steel, lights }: DeckFrame,
  s: number,
  accent: number,
) {
  const x = s * 1.167;
  steel.box(bright, [x, 1.176, -1.469], 0.077, 2.315, 0.119, 0.015);
  graphite.box(seal, [s * 1.23, 1.163, -1.463], 0.061, 2.29, 0.074, 0.015);
  steel.beam(steelBlue, [s * 1.174, 2.172, -1.536], [s * 1.003, 2.341, -1.536], 0.083, 0.062);
  for (const y of [0.281, 1.11, 1.98]) {
    graphite.box(smoke, [x, y, -1.521], 0.207, 0.194, 0.063, 0.015);
    steel.rod(bright, [x, y - 0.138, -1.562], [x, y + 0.138, -1.562], 0.041);
    steel.rod(steelBlue, [x, y - 0.053, -1.562], [x, y + 0.053, -1.562], 0.049);
    painted.rod(accent, [x, y - 0.011, -1.562], [x, y + 0.011, -1.562], 0.05);
    for (const h of [-0.057, 0.057]) {
      steel.rod(bright, [s * 1.092, y + h, -1.545], [s * 1.092, y + h, -1.567], 0.017, 6);
    }
  }
  const release = 1.028 * s;
  graphite.box(smoke, [release, 1.488, -1.506], 0.213, 0.358, 0.094, 0.013);
  steel.box(steelBlue, [release, 1.488, -1.556], 0.175, 0.312, 0.029);
  graphite.rod(seal, [release, 1.543, -1.566], [release, 1.543, -1.597], 0.073);
  steel.rod(bright, [release, 1.543, -1.595], [release, 1.543, -1.63], 0.052, 8);
  painted.box(0xd44727, [release, 1.477, -1.638], 0.062, 0.215, 0.044, 0.012);
  painted.box(amber, [release, 1.396, -1.662], 0.055, 0.024, 0.009);
  const a = s * 1.524;
  const b = s * 2.584;
  for (const outer of [true, false]) {
    const offset = outer ? 0.078 : 0;
    const h = 2.277 + offset;
    const pts: Point[] = [
      [a - s * offset, 0.234, -1.49],
      [a - s * offset, h - 0.214, -1.49],
      [a - s * offset, h - 0.076, -1.49],
      [a + s * (0.075 - offset), h, -1.49],
      [b - s * (0.075 - offset), h, -1.49],
      [b + s * offset, h - 0.076, -1.49],
      [b + s * offset, h - 0.235, -1.49],
      [b + s * offset, 0.235, -1.49],
    ];
    if (outer) steel.pipe(bright, pts, 0.029);
    else painted.pipe(copper, pts, 0.023);
  }
  for (const location of [s * 1.485, s * 2.623]) {
    graphite.box(smoke, [location, 0.216, -1.425], 0.16, 0.292, 0.22, 0.018);
    for (const h of [0.45, 1.57, 2.081]) {
      steel.box(steelBlue, [location, h, -1.437], 0.16, 0.053, 0.189);
      graphite.rod(seal, [location, h, -1.522], [location, h, -1.544], 0.016, 6);
    }
  }
  graphite.box(smoke, [s * 2.04, 0.819, -1.429], 0.916, 0.112, 0.184);
  for (let i = 0; i < 7; i++) {
    const pos = s * (1.692 + i * 0.114);
    painted.box(i === 0 ? accent : steelBlue, [pos, 0.817, -1.525], 0.093, 0.073, 0.024);
  }
  lights.box(0x70ebae, [s * 1.692, 0.817, -1.547], 0.066, 0.023, 0.02);
  graphite.box(seal, [s * 0.55, 0.532, -1.484], 0.715, 0.107, 0.028);
  for (let i = 0; i < 8; i++) {
    const tx = s * (0.255 + i * 0.083);
    painted.beam(amber, [tx, 0.487, -1.501], [tx + s * 0.055, 0.577, -1.501], 0.011, 0.036);
  }
}

function windSensor({ steel, graphite, painted }: DeckFrame, accent: number) {
  const x = -2.394,
    z = -11.772;
  const at = (y: number): Point => [x, y, z];
  for (const y of [0.765, 0.947]) {
    graphite.box(smoke, [-2.221, y, z], 0.086, 0.091, 0.113, 0.013);
    steel.box(steelBlue, [-2.317, y, z], 0.184, 0.041, 0.053, 0.007);
    steel.rod(bright, at(y - 0.034), at(y + 0.034), 0.046);
  }
  graphite.rod(seal, at(0.713), at(0.851), 0.032);
  steel.rod(steelBlue, at(0.762), at(1.35), 0.027);
  graphite.pipe(
    seal,
    [at(0.735), at(0.671), [-2.351, 0.608, z], [-2.288, 0.603, z], [-2.226, 0.639, z]],
    0.012,
  );
  steel.rod(bright, at(1.287), at(1.331), 0.043);
  painted.rod(accent, at(1.325), at(1.356), 0.062, 18);
  graphite.rod(smoke, at(1.351), at(1.393), 0.106, 24);
  steel.rod(bright, at(1.389), at(1.397), 0.112, 24);
  for (let i = 0; i < 3; i++) {
    const angle = (i * 2 * Math.PI) / 3;
    const offset = (y: number, r: number): Point => [
      x + r * Math.sin(angle),
      y,
      z + r * Math.cos(angle),
    ];
    steel.rod(steelBlue, offset(1.389, 0.092), offset(1.525, 0.092), 0.009, 8);
    for (const sign of [-1, 1]) {
      const y = 1.459 + sign * 0.063;
      graphite.rod(seal, offset(y, -0.066), offset(y - 0.017 * sign, -0.066), 0.016, 8);
    }
  }
  graphite.rod(seal, at(1.521), at(1.537), 0.111, 24);
  painted.rod(0xeeeadd, at(1.534), at(1.559), 0.12, 24);
  painted.rod(0xd8ddda, at(1.557), at(1.568), 0.092, 24);
}

function safetyLine({ steel, graphite, painted }: DeckFrame) {
  graphite.box(seal, [2.116, 0.776, -11.862], 0.182, 0.242, 0.094, 0.02);
  graphite.rod(smoke, [2.091, 0.668, -11.937], [2.091, 0.884, -11.937], 0.104, 20);
  for (const h of [0.68, 0.869]) {
    steel.rod(steelBlue, [2.091, h - 0.012, -11.937], [2.091, h + 0.012, -11.937], 0.109, 20);
    painted.rod(amber, [2.091, h - 0.005, -11.937], [2.091, h + 0.005, -11.937], 0.111, 20);
  }
  painted.box(0xe15532, [1.965, 0.776, -11.939], 0.112, 0.085, 0.011);
  steel.box(bright, [1.921, 0.776, -11.938], 0.036, 0.148, 0.048, 0.012);
  graphite.rod(seal, [1.921, 0.739, -11.938], [1.921, 0.813, -11.938], 0.031);
  graphite.box(smoke, [-2.08, 0.776, -11.873], 0.123, 0.194, 0.091, 0.012);
  steel.pipe(
    bright,
    [
      [-2.081, 0.837, -11.89],
      [-2.061, 0.837, -11.943],
      [-1.982, 0.83, -11.943],
      [-1.982, 0.722, -11.943],
      [-2.061, 0.716, -11.943],
      [-2.081, 0.716, -11.89],
    ],
    0.012,
  );
}

function gripPlate({ steel, graphite }: DeckFrame) {
  for (const side of [-1, 1]) {
    const x = side * 0.857;
    steel.box(steelBlue, [x, 0.0005, -11.35], 0.042, 0.006, 0.9);
    for (let i = 0; i < 4; i++) {
      const z = -11.742 + 0.26 * i;
      graphite.rod(seal, [x, 0.003, z], [x, 0.005, z], 0.013, 10);
      steel.rod(bright, [x, 0.004, z], [x, 0.006, z], 0.009, 6);
    }
    for (let j = 0; j < 12; j++) {
      const z = -11.749 + 0.069 * j;
      graphite.box(0x3d4950, [0.415 * side, 0.0007, z], 0.754, 0.004, 0.014);
    }
  }
}

export function doorHardware({ steel, graphite }: DeckFrame, s: number) {
  const screw = (x: number, y: number, z: number, r: number) => {
    steel.rod(steelBlue, [x, y, z + 0.001], [x, y, z - 0.0015], r, 10);
    graphite.rod(seal, [x, y, z - 0.0015], [x, y, z - 0.002], r * 0.395, 6);
  };
  for (const x of [0.082, 1.031]) {
    for (const y of [0.117, 0.347]) screw(x * s, y, -1.493, 0.01);
  }
  for (const x of [0.959, 1.097]) {
    for (const y of [1.352, 1.624]) screw(x * s, y, -1.5705, 0.007);
  }
  const latch = s * 1.028;
  steel.rod(bright, [latch, 1.543, -1.659], [latch, 1.543, -1.663], 0.019, 16);
  screw(latch, 1.543, -1.663, 0.014);
}

export function deckHardware(frame: DeckFrame, accent: number) {
  gripPlate(frame);
  windSensor(frame, accent);
  safetyLine(frame);
  frame.steel.box(steelBlue, [0, 2.334, -1.489], 2.309, 0.072, 0.145, 0.013);
  frame.graphite.box(seal, [0, 2.288, -1.474], 2.164, 0.023, 0.106);
  for (const s of [-1, 1]) {
    returnRail(frame, s, accent);
    sideHarness(frame, s);
    socket(frame, s, accent);
    airlock(frame, s, accent);
    doorHardware(frame, s);
    for (const z of [-10.2, -5.4]) serviceHatch(frame, s, z);
  }
}
