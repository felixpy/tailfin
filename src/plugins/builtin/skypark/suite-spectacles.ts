import { Matrix4, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three/webgpu';
import { Joinery, type Stock, type Pt, fine, brass, opal } from './suite-kit';
import { bindBook } from './suite-atlas';

const wire = fine(brass);
const celluloid = fine([0x462921, 0.231, 0.029, 3]);
const centre = [-97.2, 35.686, 57.46] as const;
const yaw = -0.224;
const face = new Matrix4()
  .makeRotationY(yaw)
  .multiply(new Matrix4().makeRotationX(-0.0267))
  .multiply(new Matrix4().makeRotationZ(0.05775))
  .setPosition(...centre);

function folded(k: Joinery, side: number) {
  const y = side < 0 ? -6.18 : -9.61;
  const tip = (x: number, h: number, z: number): Pt => [side * x, h, z];
  k.curve(
    wire,
    [tip(55.02, -1.08, -8.1), tip(59.62, -1.6, -8.7), tip(61.24, -3.8, -8.7), tip(61.37, y, -8.7)],
    1.18,
  );
  k.pin(wire, tip(61.37, y, -11.41), tip(61.37, y, -6.25), 1.55);
  k.pin(celluloid, tip(61.37, y, -11.55), tip(61.37, y, -11.38), 0.87);
  k.curve(
    wire,
    [
      tip(61.37, y, -8.7),
      tip(28.27, y - 0.66, -9.8),
      tip(-9.53, y - 0.97, -9.6),
      tip(-30.6, y - 0.92, -8.4),
    ],
    0.96,
  );
  k.curve(
    celluloid,
    [
      tip(-29.68, y - 0.92, -8.4),
      tip(-44.82, y - 1.07, -5.15),
      tip(-53.45, y - 0.43, 3.75),
      tip(-59.58, -9.93, 16.63),
      tip(-64.9, -10.6, 21.86),
    ],
    1.92,
  );
  k.bead(celluloid, tip(-64.9, -10.6, 21.86), [2, 1.93, 1.95]);
}

function fitting(k: Joinery) {
  return new (class extends Joinery {
    override add(stock: Stock, geometry: BufferGeometry) {
      k.add(stock, bindBook(geometry.applyMatrix4(face)));
    }
  })();
}

function socket<T extends BufferGeometry>(g: T, side: number) {
  return g
    .scale(1, 1, 0.871)
    .rotateZ(-side * 0.047)
    .translate(31.65 * side, 0, 0);
}

export function spectacles(kit: Joinery) {
  const k = fitting(kit);
  for (const side of [-1, 1]) {
    k.add(wire, socket(new TorusGeometry(25.6, 1.21, 9, 63).rotateX(-Math.PI / 2), side));
    folded(k, side);
    k.curve(
      wire,
      [
        [side * 6.27, 0.63, 3.14],
        [side * 8.35, -3.31, 2.2],
        [side * 8.42, -5.43, 2.11],
      ],
      0.72,
    );
    k.bead(fine([0xb58d61, 0.37, 0.21]), [side * 8.42, -6.1, 2.11], [1.63, 2.94, 5.22]);
  }
  k.curve(
    wire,
    [
      [-8, 0.92, -7.5],
      [-5.4, 2.64, -11.15],
      [0, 3.22, -12.98],
      [5.4, 2.64, -11.15],
      [8, 0.92, -7.5],
    ],
    1.08,
  );
}

export function readingLenses(kit: Joinery) {
  const k = fitting(kit);
  for (const side of [-1, 1]) {
    const r = 139,
      d = 25.47;
    const lens = new SphereGeometry(r, 60, 7, 0, Math.PI * 2, 0, Math.asin(d / r)).translate(
      0,
      -Math.sqrt(r * r - d * d),
      0,
    );
    k.add(opal, socket(lens, side));
  }
}

export function underSpectacles(c: CanvasRenderingContext2D) {
  c.save();
  c.translate(366, 248);
  c.scale(732 / 398, 496 / 272);
  c.translate(centre[0], centre[2]);
  c.rotate(-yaw);
  c.strokeStyle = '#41271809';
  c.lineWidth = 4.1;
  c.shadowColor = '#26150692';
  c.shadowBlur = 10;
  c.shadowOffsetY = 4;
  c.lineCap = 'round';
  for (const sign of [-1, 1]) {
    for (let i = 1; i < 7; i++) {
      c.beginPath();
      c.ellipse(31.65 * sign, 1.21, 21.08 + i * 1.3, 17.78 + i * 1.3, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }
  c.shadowBlur = 5;
  c.lineWidth = 4.2;
  c.strokeStyle = '#36241258';
  c.beginPath();
  c.moveTo(-64.9, 21.86);
  c.bezierCurveTo(-45, 6, -64, -9.35, 0, -9.35);
  c.bezierCurveTo(64, -9.35, 45, 6, 64.9, 21.86);
  c.stroke();
  c.restore();
}
