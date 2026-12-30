import { Float32BufferAttribute, LatheGeometry, Vector2 } from 'three/webgpu';
import { type Joinery, type Pt, type Stock, ebony, iron, tint } from './suite-kit';
import { windowCase, type Suite } from './suite-plan';

export function pull(
  k: Joinery,
  s: Suite,
  at: Pt,
  width: number,
  facing: '-x' | '+x' | '+z' | '+x-vertical' = '-x',
) {
  const [x, y, z] = at;
  const pin = (u: number, d: number): Pt =>
    facing === '+x-vertical'
      ? [x + d, y + u, z]
      : facing === '+z'
        ? [x + u, y, z + d]
        : [x + (facing === '+x' ? d : -d), y, z + u];
  const depth = 0.037;
  const reach = width / 2;
  const end = reach - 0.016;
  const bronze = tint(s.trim, 0.55);
  const polished: Stock = [s.trim[0], s.id === 'nadir' ? 0.221 : 0.172, 0.859];
  const rose = s.id === 'nadir' ? iron : bronze;
  for (const side of [-1, 1]) {
    const support = (d: number) => pin(side * end, d);
    k.pin(rose, support(-0.001), support(0.0028), 0.0185, 16, 0.017);
    k.pin(s.trim, support(0.0028), support(0.0055), 0.0168, 16, 0.0141);
    k.pin(bronze, support(0.0055), support(0.011), 0.0115, 12, 0.0072);
    k.pin(s.trim, support(0.011), support(depth), 0.0072, 12, 0.0084);
  }

  const stations = [
    [0.0083, 0, 1.061],
    [0.0087, end - 0.014, 0.963],
    [0.009, end - 0.011, 0.635],
    [0.0103, end - 0.01, 0.912],
    [0.0105, end + 0.009, 0.867],
    [0.009, end + 0.01, 0.437],
    [0.0101, end + 0.011, 0.939],
    [0.0101, reach - 0.002, 1.073],
    [0.0085, reach, 1],
    [0.005, reach, 0.751],
    [0.0043, reach - 0.0007, 0.526],
    [0, reach - 0.0007, 0.721],
  ] as const;
  const profile = [
    ...stations
      .slice(1)
      .toReversed()
      .map(([r, u, ao]) => [r, -u, ao] as const),
    ...stations,
  ];
  const g = new LatheGeometry(
    profile.map(([r, u]) => new Vector2(r, u)),
    16,
  );
  const p = g.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) shade[i] = profile[i % profile.length]![2];
  g.setAttribute('thread', new Float32BufferAttribute(shade, 1));
  if (facing === '+z') g.rotateZ(-Math.PI / 2);
  else if (facing !== '+x-vertical') g.rotateX(Math.PI / 2);
  k.add(polished, g.translate(...pin(0, depth)));
}

export function doorHinge(s: Suite, side: number) {
  const library = s.id === 'sky-gate';
  return {
    x: library ? -2.87 : -2.956,
    z: windowCase.centre + (side * windowCase.span) / 2,
    y: library ? 0.353 : 1,
    height: library ? 0.576 : 1.642,
  };
}

export function cabinetDoor(k: Joinery, s: Suite, side: number) {
  const hinge = doorHinge(s, side);
  const { y, height } = hinge;
  const x = hinge.x - 0.004;
  const width = windowCase.span / 2 - 0.011;
  const z = hinge.z - side * (0.005 + width / 2);
  const library = s.id === 'sky-gate';
  k.block(library ? s.trim : tint(s.wood, 1.18), [x - 0.019, y, z], [0.038, height, width], 0.008);
  if (library) k.block(s.wood, [x - 0.001, y, z], [0.006, height - 0.023, width - 0.023], 0.002);
  for (const direction of [-1, 1]) {
    const centre = hinge.y + direction * (height * 0.5 - 0.098);
    k.block(
      s.trim,
      [hinge.x - 0.003, centre, hinge.z - side * 0.011],
      [0.005, 0.033, 0.027],
      0.001,
    );
  }
  const grip = windowCase.centre + side * 0.073;
  pull(
    k,
    s,
    [x + (library ? 0.002 : 0), library ? 0.443 : 1.147, grip],
    library ? 0.154 : 0.219,
    '+x-vertical',
  );
}

export function cornerDoors(k: Joinery, s: Suite) {
  const { x, y, height } = doorHinge(s, 1);
  k.block(ebony, [x - 0.05, y, -1.831], [0.022, height + 0.017, 1.632], 0.007);
  k.block(s.wood, [x - 0.027, y, windowCase.blind], [0.041, height, 0.559], 0.009);
  k.block(s.trim, [x - 0.007, y, -2.09], [0.004, height - 0.016, 0.006], 0.001);
  for (const side of [-1, 1]) {
    const h = doorHinge(s, side);
    k.block(s.wood, [x - 0.027, y, h.z + side * 0.017], [0.045, height, 0.022], 0.003);
    for (const sign of [-1, 1]) {
      const centre = y + sign * (height * 0.5 - 0.098);
      k.block(s.trim, [x - 0.003, centre, h.z + side * 0.008], [0.007, 0.052, 0.021], 0.001);
      k.pin(s.trim, [h.x, centre - 0.029, h.z], [h.x, centre + 0.029, h.z], 0.0064, 12);
      k.pin(iron, [h.x, centre - 0.003, h.z], [h.x, centre + 0.003, h.z], 0.0066, 12);
    }
    cabinetDoor(k, s, side);
  }
}
