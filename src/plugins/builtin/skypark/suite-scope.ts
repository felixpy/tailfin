import * as T from 'three/webgpu';
import {
  type Joinery,
  type Stock,
  type Pt,
  charcoal,
  garnet,
  brass,
  steel,
  iron,
  fine,
  tint,
} from './suite-kit';
import { scopeBase, type Suite } from './suite-plan';

const { x, z } = scopeBase;
const yaw = 0.578,
  slope = 0.276;
const sn = Math.sin(yaw),
  cs = Math.cos(yaw);
const norm = Math.hypot(1, slope);
export const scopeAxis = new T.Vector3(-sn, -slope, -cs).normalize();
const alloy = fine([0x57616a, 0.315, 0.527]);
const grip = fine([0x323d44, 0.55, 0.026]);
const nickel = fine([0xc3c0ac, 0.249, 0.724]);
const dark = fine(iron);
const red = fine(tint(garnet, 1.284));

export function scopePoint(t: number, off = 0, h = 0): Pt {
  return [x - t * sn + off * cs, 1.453 - slope * t + h, z - t * cs - off * sn];
}
const at = scopePoint;
type Profile = [radius: number, station: number][];

function barrel(k: Joinery, stock: Stock, outside: number, profile: Profile, height = 0) {
  const spin = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    scopeAxis.clone().multiplyScalar(outside),
  );
  const g = new T.LatheGeometry(
    profile.map(([r, t]) => new T.Vector2(r, t * norm)),
    56,
  );
  k.add(stock, g.applyQuaternion(spin).translate(...at(0, 0, height)));
}

function tripod(k: Joinery, s: Suite) {
  for (let i = 0; i < 3; i++) {
    const a = (2 * Math.PI * i) / 3 + scopeBase.yaw;
    const leg = (r: number, h: number): Pt => [x + Math.sin(a) * r, h, z + Math.cos(a) * r];
    const foot = leg(scopeBase.radius, 0.046);
    k.disc(charcoal, foot, 0.051, 0.092, true, 0.044);
    k.hoop(grip, leg(scopeBase.radius, 0.017), 0.05, 0.0026, true);
    k.pin(steel, foot, leg(0.24, 0.608), 0.021, 18);
    k.pin(s.wood, leg(0.277, 0.513), leg(0.058, 1.141), 0.052, 12, 0.061);
    k.pin(brass, leg(0.292, 0.47), leg(0.271, 0.53), 0.059, 18);
    k.pin(iron, leg(0.295, 0.462), leg(0.291, 0.474), 0.056, 18);
    k.pin(iron, leg(0.088, 1.056), leg(0.05, 1.165), 0.067, 18);
    k.pin(nickel, leg(0.087, 1.05), leg(0.083, 1.061), 0.064, 18);
    k.pin(iron, leg(0.241, 0.597), [x, 0.468, z], 0.012);
    k.block(alloy, leg(0.117, 1.102), [0.099, 0.085, 0.048], 0.017, 0, a);
    k.pin(nickel, leg(0.134, 1.102), leg(0.151, 1.102), 0.022, 20);
    k.pin(dark, leg(0.15, 1.102), leg(0.152, 1.102), 0.009, 6);
  }
  k.disc(iron, [x, 0.463, z], 0.155, 0.021);
  k.profile(
    alloy,
    [x, 0, z],
    [
      [0, 1.123],
      [0.136, 1.123],
      [0.146, 1.129],
      [0.146, 1.148],
      [0.138, 1.156],
      [0.129, 1.163],
      [0.129, 1.238],
      [0.143, 1.243],
      [0.144, 1.249],
      [0.139, 1.265],
      [0.101, 1.27],
      [0, 1.27],
    ],
  );
  k.disc(brass, [x, 1.162, z], 0.147, 0.011);
  k.disc(dark, [x, 1.189, z], 0.14, 0.046);
  k.disc(red, [x, 1.215, z], 0.14, 0.008);
  k.disc(nickel, [x, 1.222, z], 0.1295, 0.005);
  k.disc(dark, [x, 1.267, z], 0.142, 0.019);
  for (let i = 0; i < 4; i++) {
    const g = new T.CylinderGeometry(
      0.14028,
      0.14028,
      0.033,
      48,
      1,
      true,
      (i * Math.PI) / 2 - Math.PI / 36,
      Math.PI / 2,
    );
    const uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) {
      const u = uv.getX(j),
        v = uv.getY(j);
      uv.setXY(j, (64 * i + 4 + 50 * v) / 250, (5 + 496 * u) / 506);
    }
    g.setAttribute('thread', new T.BufferAttribute(new Float32Array(uv.count).fill(1), 1));
    k.add([0xfffcf1, 0.354, 0.051, 0, -7], g.translate(x, 1.189, z));
  }
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16;
    k.block(
      grip,
      [x + Math.sin(a) * 0.138, 1.242, z + Math.cos(a) * 0.138],
      [0.027, 0.017, 0.016],
      0.004,
      0,
      a,
    );
  }
  k.block(brass, [x, 1.218, z + 0.14], [0.021, 0.014, 0.008], 0.003);
  k.block(red, [x, 1.216, z + 0.144], [0.0026, 0.012, 0.002]);
}

function fork(k: Joinery, side: number) {
  const wing = new T.Shape();
  wing.moveTo(-0.074, -0.181);
  wing.bezierCurveTo(-0.072, -0.13, -0.052, -0.09, -0.067, -0.017);
  wing.absarc(0, 0, 0.069, Math.PI + 0.243, -0.243, true);
  wing.bezierCurveTo(0.049, -0.084, 0.076, -0.127, 0.08, -0.181);
  wing.closePath();
  const slot = new T.Path();
  slot.moveTo(-0.016, -0.09);
  slot.quadraticCurveTo(0, -0.069, 0.016, -0.09);
  slot.lineTo(0.028, -0.143);
  slot.quadraticCurveTo(0, -0.151, -0.028, -0.143);
  slot.closePath();
  wing.holes.push(slot);
  const arm = new T.ExtrudeGeometry(wing, {
    depth: 0.031,
    curveSegments: 13,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 3,
  });
  k.add(
    alloy,
    arm
      .translate(0, 0, -0.0155)
      .rotateY(yaw - Math.PI / 2)
      .translate(...at(0, 0.136 * side)),
  );
  k.block(nickel, at(0, side * 0.125, -0.18), [0.073, 0.018, 0.174], 0.006, 0, yaw);
  k.block(dark, at(0, side * 0.104, -0.192), [0.106, 0.021, 0.174], 0.007, 0, yaw);
  const pivot = (distance: number): Pt => at(0, side * distance);
  k.pin(iron, pivot(0.081), pivot(0.12), 0.064, 44);
  k.pin(nickel, pivot(0.152), pivot(0.162), 0.06, 52, 0.054);
  k.pin(red, pivot(0.161), pivot(0.166), 0.052, 52);
  k.pin(grip, pivot(0.165), pivot(0.19), 0.048, 52);
  k.pin(brass, pivot(0.189), pivot(0.195), 0.039, 52, 0.035);
  k.pin(dark, pivot(0.194), pivot(0.199), 0.027, 52);
  k.pin(nickel, pivot(0.198), pivot(0.202), 0.012, 18);
  k.pin(dark, pivot(0.201), pivot(0.2024), 0.006, 6);
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * i) / 16;
    const v = 0.048 * Math.cos(a);
    const h = 0.048 * Math.sin(a) + slope * v;
    k.pin(alloy, at(v, side * 0.166, h), at(v, side * 0.19, h), 0.00219, 6);
  }
}

function focuser(k: Joinery) {
  barrel(k, alloy, -1, [
    [0.026, 0.21],
    [0.089, 0.21],
    [0.089, 0.257],
    [0.084, 0.265],
    [0.07, 0.3],
    [0.066, 0.314],
    [0.066, 0.359],
    [0.054, 0.378],
    [0.034, 0.398],
    [0.023, 0.398],
  ]);
  barrel(k, nickel, -1, [
    [0.066, 0.341],
    [0.067, 0.341],
    [0.068, 0.345],
    [0.068, 0.352],
    [0.066, 0.356],
  ]);
  k.pin(steel, at(-0.487), at(-0.381), 0.03, 40);
  k.pin(red, at(-0.423), at(-0.413), 0.032, 40);
  barrel(k, grip, -1, [
    [0.022, 0.452],
    [0.037, 0.452],
    [0.041, 0.459],
    [0.041, 0.495],
    [0.044, 0.5],
    [0.044, 0.537],
    [0.042, 0.542],
    [0.032, 0.542],
    [0.029, 0.539],
    [0.029, 0.505],
    [0.024, 0.502],
  ]);
  barrel(k, nickel, -1, [
    [0.028, 0.52],
    [0.0296, 0.521],
    [0.0296, 0.529],
    [0.027, 0.53],
    [0.025, 0.526],
    [0.025, 0.514],
  ]);
  k.pin(dark, at(-0.505), at(-0.513), 0.0296, 48);
  k.pin(nickel, at(-0.498), at(-0.494), 0.043, 48);
  for (let i = 0; i < 40; i++) {
    const turn = (Math.PI * i) / 20;
    const r = 0.04125;
    const rim = (station: number) =>
      at(
        station + (slope * r * Math.sin(turn)) / norm,
        r * Math.cos(turn),
        r * Math.sin(turn) * norm,
      );
    k.pin(alloy, rim(-0.491), rim(-0.464), 0.00156, 6);
  }
  for (const side of [-1, 1]) {
    const on = (d: number) => at(-0.313, side * d, 0.004);
    k.pin(steel, on(0.041), on(0.106), 0.011, 24);
    k.pin(brass, on(0.073), on(0.093), 0.021, 24);
    k.pin(dark, on(0.091), on(0.118), 0.035, 40);
    k.pin(nickel, on(0.117), on(0.1215), 0.031, 40);
    k.pin(red, on(0.121), on(0.123), 0.023, 36);
    k.pin(nickel, on(0.122), on(0.125), 0.013, 24);
    k.pin(dark, on(0.124), on(0.126), 0.006, 6);
    for (let i = 0; i < 30; i++) {
      const a = (Math.PI * i) / 15;
      const t = -0.313 + 0.034 * Math.cos(a);
      const h = 0.004 + 0.034 * Math.sin(a) + slope * (t + 0.313);
      k.pin(alloy, at(t, 0.091 * side, h), at(t, 0.117 * side, h), 0.00246, 6);
    }
  }
}

function finderscope(k: Joinery) {
  const h = 0.175;
  for (const t of [-0.174, 0.197]) {
    k.pin(dark, at(t, 0, 0.084), at(t, 0, h), 0.019, 22);
    k.pin(nickel, at(t - 0.012, 0, h), at(t + 0.012, 0, h), 0.039, 32);
  }
  k.pin(grip, at(-0.226, 0, h), at(0.216, 0, h), 0.034, 36);
  for (const sign of [-1, 1]) {
    barrel(
      k,
      nickel,
      sign,
      [
        [0.031, 0.204],
        [0.036, 0.206],
        [0.036, 0.216],
        [0.034, 0.217],
      ],
      h,
    );
    barrel(
      k,
      alloy,
      sign,
      [
        [0.034, 0.216],
        [0.036, 0.218],
        [0.037, 0.243],
        [0.035, 0.248],
        [0.026, 0.248],
        [0.023, 0.243],
        [0.023, 0.223],
      ],
      h,
    );
    k.pin(dark, at(sign * 0.218, 0, h), at(sign * 0.23, 0, h), 0.025, 36);
  }
}

export function spyglass(k: Joinery, s: Suite) {
  tripod(k, s);
  for (const side of [-1, 1]) fork(k, side);
  k.pin(fine([0xe0ddcf, 0.314, 0.096]), at(-0.23), at(0.369), 0.105, 64, 0.112);
  for (const t of [-0.222, -0.184, 0.181, 0.321]) {
    k.pin(dark, at(t), at(t + 0.022), 0.118, 60);
    k.pin(nickel, at(t + 0.003), at(t + 0.007), 0.119, 60);
  }
  barrel(k, fine([0x743632, 0.332, 0.205]), 1, [
    [0.101, 0.348],
    [0.117, 0.348],
    [0.127, 0.361],
    [0.127, 0.473],
    [0.122, 0.485],
    [0.118, 0.488],
    [0.103, 0.488],
    [0.102, 0.485],
    [0.102, 0.401],
  ]);
  barrel(k, dark, 1, [
    [0.103, 0.415],
    [0.104, 0.486],
    [0.102, 0.492],
    [0.098, 0.492],
    [0.094, 0.482],
    [0.094, 0.428],
  ]);
  k.pin(dark, at(0.418), at(0.436), 0.098, 56);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4;
    const rim = (t: number) =>
      at(t + (slope * 0.113 * Math.sin(a)) / norm, 0.113 * Math.cos(a), 0.113 * Math.sin(a) * norm);
    k.pin(nickel, rim(0.484), rim(0.49), 0.0048, 14);
    k.pin(dark, rim(0.489), rim(0.4903), 0.0024, 6);
  }
  focuser(k);
  finderscope(k);
}

export function opticalElements(k: Joinery) {
  function crown(t: number, h: number, aperture: number, radius: number) {
    const axis = scopeAxis.clone().multiplyScalar(Math.sign(t));
    const spin = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis);
    const halfAngle = Math.asin(aperture / radius);
    const cap = new T.SphereGeometry(radius, 56, 11, 0, Math.PI * 2, 0, halfAngle);
    cap.translate(0, -radius * Math.cos(halfAngle), 0).applyQuaternion(spin);
    const right = scopeAxis
      .clone()
      .cross(new T.Vector3(0, 1, 0))
      .normalize();
    const up = right.clone().cross(scopeAxis);
    const v = new T.Vector3();
    const p = cap.getAttribute('position');
    const coords = cap.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      coords.setXY(i, 0.5 + v.dot(right) / (2 * aperture), 0.5 + v.dot(up) / (2 * aperture));
    }
    cap.setAttribute('thread', new T.BufferAttribute(new Float32Array(p.count).fill(1), 1));
    cap.translate(...scopePoint(t, 0, h));
    k.add(steel, cap);
  }
  crown(-0.5195, 0, 0.0258, 0.047);
  crown(0.443, 0, 0.0947, 0.238);
  for (const sign of [-1, 1]) crown(0.233 * sign, 0.175, 0.0236, 0.049);
}
