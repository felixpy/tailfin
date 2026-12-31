import { polar, type Frame } from './nadir-frame';
import { gear } from './nadir-apron-layout';

export function hardstand(frame: Frame, a: number) {
  const p = frame.paint;
  const bound = 0.2065;
  const front = { angle: a, arc: bound * 2, steps: 96 };
  frame.skin(
    p.slate,
    [
      [908, 789],
      [911, 791],
      [909, 792.5],
      [882, 792.52],
    ],
    { ...front, tiles: 10, courses: 1.2 },
  );
  const bearings = [-bound];
  for (let i = 1; i <= front.steps; i++) {
    const b = bound * ((2 * i) / front.steps - 1);
    const service = (b > -0.125 && b < -0.075) || Math.abs(b) > 0.14;
    if (service && (b < -0.17 || (b > -0.121 && b < -0.091) || (b > 0.141 && b < 0.17)))
      bearings.push(b - bound / front.steps);
    else if (i % 2) continue;
    bearings.push(b);
  }
  const rows = [];
  for (let r = 882; r > 716; r -= r > 825 && r <= 874 ? 2 : r > 795 ? 4 : r < 746 ? 6 : 10) {
    rows.push(bearings.map((b) => polar(a + b, [r, 792.52])));
  }
  rows.push(bearings.map((b) => polar(a + b, [716, 792.52])));
  const ca = Math.cos(a),
    sa = Math.sin(a);
  frame.ribbon(p.apron, rows, [], (v) => {
    const x = v.x * ca + v.z * sa,
      z = v.x * sa - v.z * ca;
    const r = Math.hypot(x, z);
    const eave = 1 - 0.57 * Math.min(1, Math.max(0, (884 - r) / 147));
    const run = Math.abs(x);
    const shoulder = Math.max(0, r * bound - run);
    const reveal = 1 - 0.65 * Math.max(0, 1 - shoulder / 20) ** 2;
    const well = Math.max(0, 1 - ((run - 131) / 22) ** 2 - ((z - (x < 0 ? 840 : 806)) / 16) ** 2);
    const tender = Math.exp(-((x + 85) ** 2 / 90 + (z - 831) ** 2 / 499));
    const tire = gear.reduce(
      (near, [u, , w]) => Math.min(near, (x - w) ** 2 + (z - u) ** 2),
      Infinity,
    );
    const tug = Math.exp(
      -((x - (x < 0 ? -151 : 131)) ** 2 / 13 + (z - (x < 0 ? 862 : 854)) ** 2 / 46),
    );
    const visibility =
      (1 - 0.84 * tug) * (1 - 0.86 * well) * (1 - 0.57 * tender) * (1 - 0.91 * Math.exp(-tire / 7));
    return [x / 26, z / 26, eave * reveal * visibility];
  });
  frame.skin(
    p.iron,
    [
      [900, 787],
      [910, 789],
      [911.4, 790],
      [911.2, 791.4],
      [908, 792],
    ],
    front,
  );
  frame.skin(
    p.ivory,
    [
      [905, 792.6],
      [903, 792.6],
    ],
    front,
  );
}
