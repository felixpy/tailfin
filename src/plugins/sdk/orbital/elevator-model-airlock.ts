import * as T from 'three/webgpu';
import {
  Parts,
  type Paint,
  dark,
  gun,
  slate,
  zinc,
  orange,
  rubber,
  shadow,
  aqua,
} from './room-parts';
import { fixture, nickel, collar, disk, turn } from './capsule-model-skin';
import { anodized, hardChrome, guideLight as guide } from './elevator-model-yard';
import {
  satin,
  scuffPlate,
  pull,
  doorSkin,
  pearl,
  bronze,
  champagne,
  umber,
  shellLight,
  cove,
  frontPanel,
  gauge,
} from './elevator-model-trim';

function release(f: Parts) {
  const y = 0.089;
  const boss = fixture(f, [0, y, 0], Math.PI / 2);
  disk(f, rubber, 0.031, 0.094, 0.012, 56, 0, y);
  turn(
    boss,
    zinc,
    [
      [0.042, 0.089],
      [0.049, 0.089],
      [0.053, 0.086],
      [0.053, 0.076],
      [0.054, 0.071],
      [0.057, 0.07],
    ],
    56,
  );
  disk(f, shadow, 0.042, 0.073, 0.011, 40, 0, y);
  turn(
    boss,
    gun,
    [
      [0.052, 0.065],
      [0.081, 0.065],
      [0.091, 0.061],
      [0.097, 0.057],
      [0.098, 0.042],
    ],
    48,
  );
  collar(f, hardChrome, 0.064, 0.065, 0.002, 0, y);
  disk(f, anodized, 0.093, 0.044, 0.008, 40, 0, y);
  disk(f, gun, 0.099, 0.031, 0.003, 32, 0, y);
  disk(f, hardChrome, 0.101, 0.024, 0.009, 6, 0, y);
  disk(f, shadow, 0.109, 0.009, 0.002, 6, 0, y);
  for (const sign of [-1, 1]) {
    disk(f, dark, 0.052, 0.0051, 0.002, 12, 0.081 * sign, y);
    disk(f, nickel, 0.053, 0.0039, 0.002, 6, 0.081 * sign, y);
    const x = 0.083 * sign;
    f.box(gun, [x, -0.099, 0.04], [0.034, 0.204, 0.023], 0.01);
    f.box(slate, [x, -0.101, 0.076], [0.021, 0.196, 0.087], 0.01);
    f.box(zinc, [x, -0.1, 0.118], [0.013, 0.177, 0.006], 0.003);
  }
  f.box(hardChrome, [0, 0.01, 0.075], [0.031, 0.089, 0.029], 0.008);
  f.box(orange, [0, -0.08, 0.077], [0.051, 0.146, 0.051], 0.015);
  for (let i = 0; i < 6; i++)
    f.box(orange, [0, -0.044 - i * 0.015, 0.082], [0.054, 0.007, 0.046], 0.003);
  for (const sign of [-1, 1]) {
    const end = -0.08 + sign * 0.073;
    f.box(rubber, [0, end - sign * 0.005, 0.077], [0.054, 0.014, 0.054], 0.005);
    f.box(champagne, [0, end + sign * 0.004, 0.077], [0.056, 0.014, 0.056], 0.004);
  }
}

function station(p: Parts, s: number) {
  const f = fixture(p, [s * 1.122, 1.273, 1.7], 0, Math.PI);
  f.box(rubber, [0, 0, 0], [0.272, 0.533, 0.024], 0.012);
  f.box(champagne, [0, 0, 0.013], [0.26, 0.519, 0.021], 0.01);
  f.box(dark, [0, 0, 0.023], [0.245, 0.502, 0.019], 0.009);
  for (const x of [-0.103, 0.103]) {
    for (const y of [-0.227, 0.227]) {
      disk(f, shadow, 0.032, 0.008, 0.002, 16, x, y);
      disk(f, zinc, 0.033, 0.006, 0.002, 16, x, y);
      disk(f, rubber, 0.0348, 0.0028, 0.001, 6, x, y);
    }
  }
  if (s > 0) {
    f.box(shadow, [0, 0.107, 0.031], [0.191, 0.173, 0.011], 0.005);
    for (let i = -3; i <= 3; i++)
      f.box(slate, [0, 0.107 + i * 0.021, 0.041], [0.176, 0.009, 0.013], 0.002, [0.35, 0, 0]);
    f.box(aqua, [0, -0.007, 0.033], [0.046, 0.004, 0.003]);
    disk(f, rubber, 0.031, 0.07, 0.016, 48, 0, -0.112);
    disk(f, zinc, 0.046, 0.057, 0.014, 48, 0, -0.112);
    disk(f, gun, 0.059, 0.048, 0.006, 48, 0, -0.112);
    collar(f, guide, 0.062, 0.044, 0.0018, 0, -0.112, 24);
    disk(f, nickel, 0.063, 0.034, 0.005, 48, 0, -0.112);
    collar(f, hardChrome, 0.066, 0.034, 0.002, 0, -0.112);
    for (const r of [0.012, 0.019])
      f.add(
        gun,
        new T.TorusGeometry(r, 0.0015, 6, 20, Math.PI * 0.8)
          .rotateZ(Math.PI * 0.1)
          .translate(0, -0.112, 0.068),
      );
    disk(f, gun, 0.067, 0.0039, 0.002, 16, 0, -0.112);
  } else release(f);
}

function outline(path: T.Path, x: number, y: number, w: number, h: number, r: number) {
  const l = x - w / 2,
    b = y - h / 2,
    right = x + w / 2,
    top = y + h / 2;
  path.moveTo(l + r, b);
  path.lineTo(right - r, b);
  path.quadraticCurveTo(right, b, right, b + r);
  path.lineTo(right, top - r);
  path.quadraticCurveTo(right, top, right - r, top);
  path.lineTo(l + r, top);
  path.quadraticCurveTo(l, top, l, top - r);
  path.lineTo(l, b + r);
  path.quadraticCurveTo(l, b, l + r, b);
  path.closePath();
}

function escutcheon(p: Parts, side: number) {
  const x = side * pull.x;
  const { y, depth } = pull;
  const frame = new T.Shape(),
    throat = new T.Path();
  outline(frame, 0, 0, 0.133, 0.382, 0.024);
  outline(throat, 0, 0, 0.098, 0.291, 0.016);
  frame.holes.push(throat);
  const lip = new T.ExtrudeGeometry(frame, {
    depth: 0.032,
    bevelSize: 0.0025,
    bevelThickness: 0.003,
    bevelSegments: 2,
    curveSegments: 5,
  });
  p.add(nickel, lip.translate(x, y, 1.863));
  p.box(shadow, [x, y, 1.898], [0.132, 0.376, 0.006], 0.003);
  for (const sign of [-1, 1]) {
    const end = y + sign * 0.137;
    p.box(gun, [x, end, 1.853], [0.055, 0.035, 0.046], 0.007);
    p.rod(champagne, [x, end - sign * 0.016, depth], [x, end - sign * 0.026, depth], 0.0137, 32);
    for (const dx of [-0.041, 0.041]) {
      const eye = y + sign * 0.17;
      p.rod(umber, [x + dx, eye, 1.861], [x + dx, eye, 1.8594], 0.0065, 16);
      p.rod(zinc, [x + dx, eye, 1.8595], [x + dx, eye, 1.8588], 0.0045, 12);
      p.rod(shadow, [x + dx, eye, 1.8589], [x + dx, eye, 1.8583], 0.002, 6);
    }
  }
  p.rod(hardChrome, [x, y - 0.116, depth], [x, y + 0.116, depth], 0.013, 36);
}

function door(s: number) {
  const p = new Parts();
  const center = s * doorSkin.center;
  function face(
    paint: Paint,
    width: number,
    height: number,
    y: number,
    z: number,
    thickness: number,
  ) {
    const plane = new T.Shape(),
      opening = new T.Path();
    outline(plane, 0, 0, width, height, 0.012);
    outline(opening, s * pull.x - center, pull.y - y, 0.115, 0.326, 0.021);
    plane.holes.push(opening);
    const sheet = new T.ExtrudeGeometry(plane, {
      depth: thickness,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 2,
      curveSegments: 5,
    });
    const pos = sheet.getAttribute('position'),
      uv = sheet.getAttribute('uv');
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, 1.3 * pos.getY(i) + s * 4.2, 1.3 * pos.getX(i) - s * 0.36);
    p.add(paint, sheet.translate(center, y, z));
  }
  p.box(gun, [s * 0.399, 1.192, 1.946], [0.798, 2.365, 0.096], 0.012);
  face(bronze, 0.754, 2.314, 1.197, 1.886, 0.018);
  face(satin, doorSkin.width, doorSkin.height, 1.204, doorSkin.front + 0.003, 0.01);
  p.box(champagne, [s * 0.043, 1.267, 1.871], [0.006, 2.077, 0.005], 0.001);
  for (let i = 0; i < 4; i++) {
    p.box(
      i === 3 ? champagne : bronze,
      [s * (0.672 + i * 0.017), 1.239, 1.871],
      [0.005, 2.028, 0.004],
      0.001,
    );
  }
  for (const radius of [0.21, 0.221]) {
    const notch = Math.asin(0.055 / radius);
    const arc = new T.TorusGeometry(
      radius,
      radius === 0.21 ? 0.003 : 0.0016,
      8,
      52,
      Math.PI - 2 * notch,
    );
    arc.rotateZ(((s > 0 ? -1 : 1) * Math.PI) / 2 + notch);
    p.add(radius === 0.21 ? bronze : champagne, arc.translate(0, 1.798, 1.871));
  }
  p.box(rubber, [s * 0.005, 1.191, 1.918], [0.01, 2.364, 0.132], 0.002);
  if (s > 0) p.box(rubber, [0.002, 1.191, 1.851], [0.014, 2.362, 0.003], 0.001);
  p.box(nickel, [s * 0.014, 1.197, 1.886], [0.011, 2.32, 0.048], 0.003);
  p.box(umber, [center, 0.158, 1.869], [0.695, 0.144, 0.011], 0.004);
  p.box(scuffPlate, [center, 0.158, 1.862], [0.684, 0.131, 0.005], 0.002);
  for (const end of [-1, 1]) {
    for (const y of [0.115, 0.201]) {
      const x = center + end * 0.316;
      p.rod(umber, [x, y, 1.86], [x, y, 1.8591], 0.0054, 16);
      p.rod(zinc, [x, y, 1.8593], [x, y, 1.8586], 0.0045, 12);
      p.rod(dark, [x, y, 1.8587], [x, y, 1.8581], 0.0018, 6);
    }
  }
  escutcheon(p, s);
  return p;
}

export function airlock(p: Parts, s: number) {
  p.box(shadow, [s * 1.537, 1.38, 1.786], [1.563, 2.771, 0.078], 0.006);
  p.box(umber, [s * 1.537, 1.376, 2.043], [1.561, 2.787, 0.074], 0.01);
  p.box(dark, [s * 1.493, 1.313, 1.7315], [1.374, 2.612, 0.047], 0.006);
  for (const [bottom, top] of [
    [0.007, 0.495],
    [0.5, 2.215],
    [2.22, 2.619],
  ] as const) {
    p.box(
      bottom === 0.007 ? bronze : pearl,
      [s * 1.493, (bottom + top) / 2, 1.705],
      [1.37, top - bottom, 0.008],
      0.0021,
    );
  }
  p.box(gun, [s * 0.804, 1.204, 1.72], [0.107, 2.408, 0.179], 0.012);
  p.box(champagne, [s * 0.806, 1.193, 1.63], [0.063, 2.363, 0.046], 0.008);
  p.box(shellLight, [s * 0.808, 1.16, 1.604], [0.012, 1.664, 0.011]);
  p.box(rubber, [s * 0.866, 1.193, 1.696], [0.021, 2.398, 0.043], 0.006);
  p.box(umber, [s * 1.45, 0.106, 1.699], [1.173, 0.222, 0.042], 0.012);
  p.box(bronze, [s * 1.45, 0.137, 1.676], [1.151, 0.132, 0.016], 0.006);
  p.box(guide, [s * 1.45, 0.077, 1.668], [0.561, 0.008, 0.007]);
  station(p, s);
  const { x: offset, y: center, z, height } = gauge;
  p.box(champagne, [s * offset, center, z + 0.023], [0.092, height + 0.062, 0.031], 0.011);
  p.box(umber, [s * offset, center, z + 0.012], [0.077, height + 0.047, 0.018], 0.008);
  const x = s * 1.624;
  for (const sign of [-1, 1]) {
    const y = 1.149 + sign * 0.363;
    p.rod(umber, [x, y, 1.706], [x, y, 1.696], 0.051, 48);
    p.rod(nickel, [x, y, 1.697], [x, y, 1.686], 0.046, 48);
    p.rod(gun, [x, y, 1.687], [x, y, 1.682], 0.028, 32);
    p.rod(nickel, [x, y, 1.686], [x, y, 1.616], 0.021, 32);
    const end = fixture(p, [x, y, 1.615], sign > 0 ? 0 : Math.PI);
    turn(
      end,
      anodized,
      [
        [-0.023, 0.0195],
        [-0.023, 0.024],
        [-0.019, 0.026],
        [0.021, 0.026],
        [0.025, 0.024],
        [0.027, 0.021],
        [0.027, 0.009],
      ],
      36,
    );
    end.rod(gun, [0, 0.024, 0], [0, 0.028, 0], 0.01, 24);
    end.rod(nickel, [0, 0.027, 0], [0, 0.029, 0], 0.007, 6);
    end.rod(shadow, [0, 0.028, 0], [0, 0.03, 0], 0.0034, 6);
    end.rod(champagne, [0, -0.078, 0], [0, -0.087, 0], 0.0227, 36);
    end.rod(gun, [0, -0.076, 0], [0, -0.081, 0], 0.0211, 36);
  }
  p.rod(hardChrome, [x, 0.783, 1.615], [x, 1.514, 1.615], 0.02, 36);
  p.rod(rubber, [x, 0.869, 1.615], [x, 1.429, 1.615], 0.022, 36);
  return door(s);
}

export function vestibule(p: Parts, arrival: boolean) {
  p.box(umber, [0, 2.612, 2.048], [4.39, 0.456, 0.57], 0.006);
  p.box(pearl, [0, 2.626, 1.74], [3.56, 0.384, 0.136], 0.011);
  p.box(bronze, [0, 2.414, 1.683], [1.721, 0.06, 0.146], 0.014);
  p.box(cove, [0, 2.417, 1.603], [1.515, 0.017, 0.016], 0.004);
  const { width, height, y, z } = frontPanel;
  p.box(champagne, [0, y, z + 0.052], [width + 0.109, height + 0.081, 0.076], 0.017);
  p.box(shadow, [0, y, z + 0.022], [width + 0.077, height + 0.053, 0.041], 0.012);

  for (const side of [-1, 1]) {
    p.box(bronze, [0.806 * side, 1.19, 2.201], [0.108, 2.391, 0.27], 0.004);
  }
  if (arrival) return;
  const gate = fixture(p, [0, 1.19, 2.316], 0, Math.PI);
  gate.box(umber, [0, 0, 0], [1.747, 2.407, 0.083], 0.018);
  gate.box(gun, [0, 0, 0.067], [1.502, 2.361, 0.072], 0.029);
  gate.box(dark, [0, 0, 0.103], [1.241, 2.297, 0.029], 0.014);
  for (const s of [-1, 1]) {
    gate.box(champagne, [s * 0.706, 0, 0.114], [0.057, 2.321, 0.039], 0.007);
    gate.box(cove, [s * 0.706, 0, 0.135], [0.017, 2.196, 0.009], 0.004);
    for (let i = 0; i < 4; i++)
      gate.box(bronze, [s * (0.497 + i * 0.027), 0, 0.118], [0.011, 2.247, 0.009], 0.003);
  }
  disk(gate, shadow, 0.117, 0.331, 0.006, 104, 0, 0.294);
  disk(gate, bronze, 0.122, 0.321, 0.013, 104, 0, 0.294);
  disk(gate, umber, 0.134, 0.298, 0.002, 104, 0, 0.294);
  collar(gate, champagne, 0.134, 0.31, 0.004, 0, 0.294, 104);
  disk(gate, champagne, 0.136, 0.196, 0.004, 104, 0, 0.294);
  disk(gate, umber, 0.14, 0.182, 0.005, 104, 0.061, 0.324);
  collar(gate, cove, 0.143, 0.194, 0.002, 0, 0.294, 104);
}
