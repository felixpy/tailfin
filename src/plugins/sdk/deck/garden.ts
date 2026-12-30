import * as T from 'three/webgpu';
import { type Stock, type Pt, Joinery, brass, ebony, enamel, tint } from './joinery';

function blade(k: Joinery, base: T.Vector3, a: number, span: number, tilt: number, tone: number) {
  const dx = Math.sin(a),
    dz = Math.cos(a),
    overhang = 0.42 + 0.212 * Math.sin(7 * a);
  const g = new T.PlaneGeometry(1, 1, 8, 14);
  const positions = g.getAttribute('position');
  for (let row = 0; row <= 14; row++) {
    const t = row / 14;
    const breadth = span * Math.pow(Math.sin(Math.PI * t), 0.76) * (0.166 - 0.056 * t) + 0.0009;
    const roll = tilt - 0.409 * t;
    const along = span * t * Math.cos(roll);
    const height = span * t * (Math.sin(tilt) - t * overhang);
    for (let i = 0; i <= 8; i++) {
      const u = (i - 4) / 4;
      const w = breadth * u * (1 + 0.091 * Math.sin(row * 1.547 + a));
      const v =
        0.028 * span * Math.sin(t * 3.6) * Math.abs(u) -
        ((w * w) / Math.max(0.005, breadth)) * 0.58;
      const p = row * 9 + i;
      positions.setXYZ(
        p,
        base.x + dx * along + dz * w,
        base.y + height + v,
        base.z + dz * along - dx * w,
      );
    }
  }
  g.computeVertexNormals();
  const back = g.clone();
  const index = back.index!;
  for (let i = 0; i < index.count; i += 3) {
    const old = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, old);
  }
  back.computeVertexNormals();
  const green: Stock = [0x447139, 0.397, 0.015];
  const rib = (i: number): Pt => [
    positions.getX(i * 9 + 4),
    positions.getY(i * 9 + 4) + 0.001,
    positions.getZ(i * 9 + 4),
  ];
  k.curve(tint(green, 1.42 * tone), [rib(0), rib(3), rib(6), rib(10), rib(13)], span * 0.0028);
  k.add(tint(green, tone), g);
  k.add(tint(green, tone * 0.51), back);
}

export function plant(k: Joinery, at: Pt, size: number, pot: Stock = enamel) {
  const [x, y, z] = at;
  const r = size * 0.174,
    h = size * 0.286;
  k.disc(brass, [x, y + 0.012, z], r * 0.918, 0.024);
  k.profile(pot, at, [
    [0, 0.024],
    [r * 0.77, 0.022],
    [r * 0.84, 0.049],
    [r * 0.997, h - 0.025],
    [r, h],
    [r * 0.877, h],
    [r * 0.862, h - 0.023],
  ]);
  k.disc(ebony, [x, y + h - 0.02, z], r * 0.889, 0.024);
  k.hoop(brass, [x, y + h - 0.021, z], r, 0.008, true);
  k.hoop(brass, [x, y + 0.049, z], r * 0.84, 0.006, true);
  const leaves = size < 0.62 ? 10 : 17;
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.399 + x * 1.994;
    const height = (0.105 + 0.593 * (i / leaves) ** 1.17) * size;
    const radial = r * (1.048 - (0.585 * i) / leaves);
    const base = new T.Vector3(x + Math.sin(a) * radial, y + h + height, z + Math.cos(a) * radial);
    const t = a + 0.125;
    const color = 0.64 + 0.411 * Math.sin(i * 9.87 + 0.2);
    k.pin(
      [0x49733d, 0.53, 0.032],
      [x + r * 0.336 * Math.sin(t), y + h - 0.015, z + r * 0.312 * Math.cos(t)],
      base.toArray(),
      size * 0.0042,
      7,
    );
    blade(
      k,
      base,
      a,
      size * (0.234 + 0.069 * Math.cos(i * 5.9)),
      0.37 + (0.921 * i) / leaves,
      color,
    );
  }
}
