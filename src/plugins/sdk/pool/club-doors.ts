import * as T from 'three/webgpu';
import { bevel } from './club-lockers-stock';
import { type Parts } from './furniture-parts';

const bronze = 0xc19c68;
const inlay = 0x315250;
const inside = 0x231d18;
const centre = 7.78;

function escutcheon(b: Parts, z: number) {
  const screw = (y: number, s: number) => {
    const offset = z + s * 0.032;
    b.add(
      'metal',
      0xdfbb83,
      new T.CylinderGeometry(0.0045, 0.0053, 0.0028, 12).rotateZ(Math.PI / 2),
      [6.8013, y, offset],
    );
    b.add('ceramic', inside, new T.BoxGeometry(0.0007, 0.0011, 0.0068).rotateX(21 * y + s), [
      6.7999,
      y,
      offset,
    ]);
  };
  b.add('metal', 0x916b3e, bevel(0.009, 0.428, 0.099, 0.003), [6.81, 1.122, z]);
  b.add('ceramic', 0x13312d, bevel(0.006, 0.413, 0.083, 0.002), [6.805, 1.122, z]);
  for (const s of [-1, 1]) {
    screw(1.122 + s * 0.194, -1);
    screw(1.122 + s * 0.194, 1);
    const y = 1.12 + s * 0.146;
    const band = new T.TorusGeometry(0.024, 0.0019, 6, 22).rotateY(Math.PI / 2);
    b.add('metal', bronze, band, [6.801, y, z]);
    b.add('metal', 0x825735, new T.CylinderGeometry(0.016, 0.017, 0.007, 22).rotateZ(Math.PI / 2), [
      6.799,
      y,
      z,
    ]);
  }
}

function grille(b: Parts, z: number) {
  const y = 0.402;
  b.add('teak', inside, bevel(0.019, 0.184, 0.648, 0.006), [6.85, y, z]);
  b.add('ceramic', 0x142c2d, bevel(0.007, 0.169, 0.632, 0.003), [6.84, y, z]);
  for (const s of [-1, 1]) {
    b.add('metal', bronze, bevel(0.023, 0.012, 0.647, 0.002), [6.837, y + s * 0.086, z]);
    b.add('metal', bronze, bevel(0.023, 0.163, 0.012, 0.002), [6.837, y, z + s * 0.318]);
  }
  for (let i = 0; i < 6; i++) {
    b.add('ceramic', inlay, bevel(0.024, 0.009, 0.622, 0.002).rotateZ(0.73), [
      6.834,
      y - 0.063 + i * 0.025,
      z,
    ]);
  }
  for (const s of [-1, 1])
    b.add('metal', bronze, bevel(0.009, 0.152, 0.005, 0.002), [6.822, y, z + s * 0.203]);
}

function hardware(b: Parts, side: number) {
  const axis = centre + side * 0.967;
  for (const y of [0.347, 1.228, 2.226]) {
    b.add(
      'shade',
      new T.Color().setScalar(0.47),
      new T.PlaneGeometry(0.097, 0.217).rotateY(-Math.PI / 2),
      [6.856, y, axis - side * 0.044],
    );
    b.add('metal', bronze, bevel(0.006, 0.095, 0.046, 0.002), [6.855, y, axis - side * 0.027]);
    for (const s of [-1, 0, 1]) {
      b.add('metal', s === 0 ? 0x987246 : bronze, new T.CylinderGeometry(0.011, 0.011, 0.036, 12), [
        6.844,
        y + s * 0.0368,
        axis,
      ]);
      if (s)
        b.add(
          'metal',
          0x644528,
          new T.CylinderGeometry(0.004, 0.004, 0.003, 8).rotateZ(Math.PI / 2),
          [6.851, y + s * 0.029, axis - side * 0.035],
        );
    }
  }
  const pull = centre + side * 0.126;
  escutcheon(b, pull);
  b.add(
    'shade',
    new T.Color().setScalar(0.42),
    new T.PlaneGeometry(0.256, 0.683).rotateY(-Math.PI / 2),
    [6.856, 1.118, pull],
  );
  for (const s of [-1, 1]) {
    const y = 1.12 + s * 0.146;
    b.add('metal', bronze, new T.CylinderGeometry(0.021, 0.021, 0.005, 24).rotateZ(Math.PI / 2), [
      6.801,
      y,
      pull,
    ]);
    b.add('metal', bronze, new T.CylinderGeometry(0.013, 0.012, 0.048, 14).rotateZ(Math.PI / 2), [
      6.782,
      y,
      pull,
    ]);
    b.add('metal', 0xe3c99e, new T.CylinderGeometry(0.016, 0.016, 0.016, 16), [6.762, y, pull]);
  }
  b.turned(
    'metal',
    bronze,
    [6.762, 0.961, pull],
    [
      [0, 0],
      [0.011, 0],
      [0.014, 0.002],
      [0.014, 0.035],
      [0.012, 0.038],
      [0.012, 0.282],
      [0.014, 0.285],
      [0.014, 0.316],
      [0.012, 0.318],
      [0, 0.318],
    ],
    28,
  );
  b.turned(
    'ceramic',
    inlay,
    [6.762, 0.998, pull],
    [
      [0.012, 0],
      [0.0135, 0.003],
      [0.0135, 0.242],
      [0.012, 0.246],
    ],
    28,
  );
}

export function serviceDoors(b: Parts) {
  for (const side of [-1, 1]) {
    const z = centre + side * 0.493;
    grille(b, z);
    hardware(b, side);
    b.add('metal', 0xa77b4b, bevel(0.005, 2.158, 0.006, 0.0015), [
      6.856,
      1.284,
      centre + side * 0.053,
    ]);
    b.add('metal', bronze, bevel(0.007, 0.013, 0.943, 0.002), [6.841, 0.162, z]);
    b.add('metal', 0xad8051, bevel(0.005, 0.008, 0.944, 0.002), [6.856, 2.328, z]);
  }
}
