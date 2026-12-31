import * as THREE from 'three/webgpu';
import type { ShipContext } from './spec';
import type { Finishes, Surfaces } from './corona-finishes';
import { Skin, sweep, tau, tone } from './corona-geometry';
import { exitVanes } from './corona-lift';
import { rimBanks } from './corona-rim';

function impeller(s: Skin) {
  const blades = 11;
  const pitch = tau / blades;
  function bladePoint(i: number, t: number, u: number) {
    const rim = THREE.MathUtils.smoothstep(t, 0.928, 1);
    const rounding = 0.46 * Math.exp(-17 * u) + 0.52 * Math.exp(-19 * (1 - u));
    const r = 4.28 + 18.5 * t - rim * rounding;
    const a = pitch * i + 0.62 * t * t + pitch * u * (1.19 - 0.47 * t);
    const reach =
      58 +
      3.65 * t +
      (1.73 + 0.44 * t) * Math.sin(Math.PI * u) -
      4.8 * u -
      0.19 * Math.exp(-u * 39);
    return new THREE.Vector3(r * Math.sin(a), -r * Math.cos(a), -reach);
  }
  function blade(i: number, t: number, u: number, colour: number) {
    const dr = bladePoint(i, t + 0.002, u).sub(bladePoint(i, t - 0.002, u));
    const dc = bladePoint(i, t, u + 0.002).sub(bladePoint(i, t, u - 0.002));
    const depth = 0.89 + 0.24 * Math.sin(t * Math.PI) - 0.53 * u * u;
    const c = tone(colour, depth);
    if (t > 0.84) {
      const index = i === 0 || i === 5;
      const edge = index ? 0xf4aa47 : 0xc3b99d;
      const tint = index ? 0.94 : 0.24;
      c.lerp(tone(edge), t > 0.94 ? 0.11 : tint);
    }
    return s.vertex(bladePoint(i, t, u), dc.cross(dr).normalize(), c, u, t);
  }
  const strips = [
    [0, 0.017, 0x74685a, 0xffedd1],
    [0.017, 0.046, 0xffedd1, 0xd8cfb8],
    [0.046, 0.12, 0xadbcc2, 0xa6b6c3],
    [0.12, 0.39, 0xa6b6c3, 0x8ea7b9],
    [0.39, 0.58, 0x8ea7b9, 0x778b9b],
    [0.58, 0.78, 0x778b9b, 0x5e7281],
    [0.78, 0.956, 0x5e7281, 0x405462],
    [0.956, 1, 0x405462, 0x293c4b],
  ] as const;
  const stations = [
    0, 0.06, 0.13, 0.19, 0.25, 0.31, 0.37, 0.425, 0.48, 0.53, 0.58, 0.63, 0.675, 0.72, 0.76, 0.8,
    0.838, 0.855, 0.891, 0.932, 0.946, 0.966, 0.987, 1,
  ];
  for (let i = 0; i < blades; i++) {
    const back = (t: number, u: number) => {
      const p = bladePoint(i, t, u);
      p.z += (0.095 + 0.27 * (1 - u) + 0.58 * Math.sin(u * Math.PI)) * (1 - 0.43 * t);
      return p;
    };
    for (const [u, v, a, b] of strips) {
      for (let k = 0; k < stations.length; k++) {
        const id = blade(i, stations[k]!, v, b);
        blade(i, stations[k]!, u, a);
        if (k) s.strip(id - 2);
      }
      const p = bladePoint(i, 1, u),
        q = bladePoint(i, 1, v);
      s.face(0x646d73, [p, q, back(1, v), back(1, u)]);
    }
    for (let k = 1; k < stations.length; k++) {
      const a = stations[k - 1]!,
        b = stations[k]!;
      s.face(0xc5bba4, [bladePoint(i, a, 0), bladePoint(i, b, 0), back(b, 0), back(a, 0)]);
      s.face(0x455462, [bladePoint(i, b, 1), bladePoint(i, a, 1), back(a, 1), back(b, 1)]);
    }
    for (const u of [0, ...strips.map(([, to]) => to)]) {
      for (const t of stations) {
        const n = back(t + 0.002, u)
          .sub(back(t - 0.002, u))
          .cross(back(t, u + 0.002).sub(back(t, u - 0.002)))
          .normalize();
        const id = s.vertex(back(t, u), n, tone(0x546574), u, t);
        if (u && t) s.quad(id - stations.length - 1, id - stations.length, id - 1, id);
      }
    }
  }
  const axis = { axisZ: true, smooth: true, u: 0.67, v: 0.1 };
  const steps = 48;
  s.face(
    0x8b9093,
    Array.from({ length: steps }, (_, i) => {
      const a = (-i * tau) / steps;
      return new THREE.Vector3(0.075 * Math.sin(a), -0.075 * Math.cos(a), -71.9);
    }),
  );
  const nose = [
    [0.075, 71.9],
    [0.48, 71.814],
    [0.9, 71.6],
    [1.33, 71.24],
    [1.67, 70.79],
    [1.95, 70.31],
    [2.19, 69.78],
    [2.5, 69.02],
  ] as const;
  sweep(s, 0xa6a4a0, nose, 0, tau, steps, axis);
  sweep(
    s,
    0x212e38,
    [
      [2.5, 69.02],
      [2.53, 68.85],
      [2.68, 68.73],
      [2.75, 68.81],
    ],
    0,
    tau,
    steps,
    axis,
  );
  sweep(
    s,
    0xd4c2a1,
    [
      [2.75, 68.81],
      [2.87, 68.69],
      [3.03, 68.35],
    ],
    0,
    tau,
    steps,
    axis,
  );
  const spinner = [
    [3.03, 68.35],
    [3.38, 67.78],
    [3.68, 67.12],
    [4.05, 66.12],
    [4.44, 64.6],
    [4.75, 63],
  ] as const;
  sweep(s, 0xd9ae71, spinner, 0, tau / 24, 2, axis);
  sweep(s, 0x415160, spinner, tau / 24, (tau * 23) / 24, steps - 2, axis);
  sweep(
    s,
    0x363f4a,
    [
      [4.75, 63],
      [4.82, 61.4],
      [4.94, 60.8],
    ],
    0,
    tau,
    steps,
    axis,
  );
  sweep(
    s,
    0xc2b49d,
    [
      [4.94, 60.8],
      [5.13, 60.5],
      [5.16, 59.95],
    ],
    0,
    tau,
    steps,
    axis,
  );
  sweep(
    s,
    0x586370,
    [
      [5.16, 59.95],
      [5.31, 58],
      [5.41, 53.24],
      [5.34, 53.16],
      [3, 53.16],
      [2.8, 52.92],
      [2.8, 49],
    ],
    0,
    tau,
    steps,
    axis,
  );
}

function instances(ctx: ShipContext, root: THREE.Group, skin: Skin, mounts: THREE.Matrix4[]) {
  const mesh = ctx.bag.track(
    new THREE.InstancedMesh(skin.geometry(ctx, true), skin.finish, mounts.length),
  );
  mesh.name = skin.finish.name + ' · fan bank';
  mounts.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = skin.finish.type !== 'MeshBasicMaterial';
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

export function thrusters(
  ctx: ShipContext,
  root: THREE.Group,
  hull: Surfaces,
  materials: Finishes,
  liftMounts: THREE.Matrix4[],
) {
  const mounts = rimBanks(hull);
  const rim = mounts.length;
  const rotor = new Skin(materials.alloy, { mapped: true, packed: true });
  impeller(rotor);
  mounts.push(...liftMounts);
  const directions = mounts.map((m, i) => (i < rim && m.elements[10] > 0 ? -1 : 1));
  const fans = instances(ctx, root, rotor, mounts);
  fans.castShadow = false;
  fans.name = 'Corona · rim and lift rotors';
  const blade = new Skin(materials.alloy, { mapped: true, packed: true });
  const section = [
    [-3.25, 0.08],
    [-3.31, -0.21],
    [-3.2, -0.34],
    [-1.6, -0.47],
    [0.5, -0.49],
    [2.7, -0.34],
    [3.24, -0.15],
    [3.26, 0.09],
    [2.77, 0.27],
    [0.62, 0.3],
  ] as const;
  const foil = (i: number, x: number) => {
    const [y, z] = section[i]!;
    return new THREE.Vector3(x, y * 0.68, z * 1.31);
  };
  const span = [-0.5, -0.484, -0.1669, -0.1655, 0.1655, 0.1669, 0.484, 0.5] as const;
  blade.face(0xb4a78d, section.map((_, i) => foil(i, -0.5)).toReversed());
  blade.face(
    0xb4a78d,
    section.map((_, i) => foil(i, 0.5)),
  );
  for (let i = 0; i < section.length; i++) {
    const j = (i + 1) % section.length;
    const metal = i < 2 ? 0xd4c8ac : i > 6 ? 0x6a7883 : 0x92a0ad;
    for (let k = 1; k < span.length; k++) {
      const a = span[k - 1]!,
        b = span[k]!;
      const c = b - a < 0.003 ? 0x29313a : b - a < 0.02 ? 0xa1937a : metal;
      blade.face(c, [foil(i, a), foil(j, a), foil(j, b), foil(i, b)]);
    }
  }
  const pivots = exitVanes();
  const vanes = instances(ctx, root, blade, pivots);
  vanes.name = 'Corona · vectoring vanes';
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  let fast = 0,
    slow = 0,
    spool = 0,
    deflection = 0;
  return (dt: number, throttle: number, speed: number, climb: number) => {
    const response = THREE.MathUtils.damp;
    spool = response(spool, throttle, 1.65, dt);
    fast = (fast + dt * (2.65 + 4.07 * spool)) % tau;
    slow = (slow + dt * (1.24 + 1.18 * spool)) % tau;
    for (let i = 0; i < mounts.length; i++) {
      const a = i < rim ? fast : slow;
      turn.makeRotationZ(i * 0.283 + directions[i]! * a);
      fans.setMatrixAt(i, matrix.multiplyMatrices(mounts[i]!, turn));
    }
    fans.instanceMatrix.needsUpdate = true;
    const target = THREE.MathUtils.clamp(speed / 340 - climb / 300, 0, 0.61);
    if (Math.abs(target - deflection) > 0.0001) {
      deflection = response(deflection, target, 1.3, dt);
      turn.makeRotationX(-deflection);
      for (let i = 0; i < pivots.length; i++) {
        vanes.setMatrixAt(i, matrix.multiplyMatrices(pivots[i]!, turn));
      }
      vanes.instanceMatrix.needsUpdate = true;
    }
  };
}
