import * as T from 'three/webgpu';
import { headrest, stowedQuilt, claspCenters, sheetY } from './furniture-restraints';
import { loadLinen, pillows } from '@/plugins/sdk/deck/linen';
import { type Kit, ink, zinc, rubber } from './furniture-kit';

const top = 0.683;
type Topology = (
  x: number,
  z: number,
  i: number,
  j: number,
) => readonly [height: number, pinned: boolean];

function settle(cols: number, rows: number, w: number, d: number, profile: Topology) {
  const cloth: T.Vector3[] = [];
  const fixed: boolean[] = [];
  const support: number[] = [];
  const springs: [number, number, number, number][] = [];
  const add = (a: number, b: number, length: number, stiffness: number) => {
    springs.push([a, b, length, stiffness]);
  };
  const dx = w / cols,
    dz = d / rows;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      const x = w * (i / cols - 0.5),
        z = d * (j / rows - 0.5);
      const [insulation, pin] = profile(x, z, i, j);
      const slack = pin ? 0 : 0.006 + 0.002 * Math.cos(k * 2.4);
      cloth.push(new T.Vector3(x, insulation + slack, z));
      support.push(insulation);
      fixed.push(pin);
      if (i) add(k, k - 1, dx * 1.017, 0.87);
      if (j) add(k, k - cols - 1, dz * 1.009, 0.86);
      if (i && j) add(k, k - cols - 2, Math.hypot(dx, dz) * 1.009, 0.43);
      if (i < cols && j) add(k, k - cols, Math.hypot(dx, dz) * 1.009, 0.43);
      if (i > 1) add(k, k - 2, dx * 2, 0.17);
      if (j > 1) add(k, k - 2 * (cols + 1), dz * 2, 0.19);
    }
  }
  const delta = new T.Vector3();
  for (let step = 0; step < 29; step++) {
    for (const [a, b, rest, stiffness] of springs) {
      if (fixed[a] && fixed[b]) continue;
      delta.subVectors(cloth[a]!, cloth[b]!);
      const length = delta.length();
      delta.multiplyScalar((rest / length - 1) * stiffness * (fixed[a] || fixed[b] ? 1 : 0.5));
      if (!fixed[a]) cloth[a]!.add(delta);
      if (!fixed[b]) cloth[b]!.sub(delta);
    }
    for (let k = 0; k < cloth.length; k++) {
      if (fixed[k]) continue;
      const point = cloth[k]!;
      point.y = Math.max(support[k]!, point.y - 0.00042);
    }
  }
  return cloth;
}

function crease(distance: number, span: number) {
  return Math.exp(-((distance / span) ** 2));
}

function fittedSheet(k: Kit) {
  const u = 94,
    v = 42,
    w = 2.102,
    d = 0.947;
  const cloth = settle(u, v, w, d, (x, z, i, j) => {
    const edge = Math.min(i, u - i, j, v - j);
    const sit = crease(x - 0.234, 0.43) * crease(z - 0.275, 0.26);
    const pleat = crease(x + 0.675 * z + 0.042, 0.041) * crease(z - 0.298, 0.173);
    const draw = crease(z - 0.385 * x + 0.028, 0.049) * crease(x - 0.196, 0.37);
    const lip = crease(x - 0.392 - 0.365 * z, 0.033) * crease(z + 0.106, 0.269);
    const height = 0.012 - 0.011 * sit + 0.017 * pleat + 0.012 * draw + 0.019 * lip;
    const covered = x < -0.085 || x > 0.452;
    return [edge === 0 ? -0.002 : covered ? sheetY - top : height, edge === 0 || covered];
  });
  const clothFace = new T.PlaneGeometry(1, 1, u, v);
  const pos = clothFace.getAttribute('position');
  const tint = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  for (const [i, p] of cloth.entries()) {
    const back = 1 - 0.55 * crease(p.z + d / 2, 0.102);
    const shade = (0.91 + 5.7 * p.y) * back;
    pos.setXYZ(i, p.x, p.y, p.z);
    tint.setXYZ(i, shade, shade, shade);
  }
  clothFace.setAttribute('color', tint);
  clothFace.computeVertexNormals();
  k.part(clothFace, 0xaea28c, 'fabric');
}

export function sleepKit(k: Kit) {
  k.box(0x615e54, [0, 0.536, 0.655], [2.19, 0.058, 1.043], 0.022, 'fabric');
  k.box(0xafa794, [0, 0.62, 0.655], [2.18, 0.126, 1.024], 0.041, 'fabric');
  k.box(0x756c5e, [0, 0.593, 1.1675], [2.094, 0.009, 0.004], 0.001, 'fabric');
  k.at([0, top, 0.655], [0, 0, 0], () => fittedSheet(k));
  loadLinen(k, (panels) => {
    const bedding: T.BufferGeometry[] = [];
    function install(g: T.BufferGeometry, kind: string, dye: number) {
      bedding.push(g);
      const color = new T.Color(dye);
      const colors = g.getAttribute('color');
      for (let i = 0; i < colors.count; i++)
        colors.setXYZ(
          i,
          color.r * colors.getX(i),
          color.g * colors.getY(i),
          color.b * colors.getZ(i),
        );
      const mesh = new T.Mesh(k.bag.track(g), k.linen);
      mesh.name = 'Berth · ' + kind;
      mesh.castShadow = mesh.receiveShadow = true;
      k.root.add(mesh);
    }
    stowedQuilt(panels[0]!, install);
    pillows(
      panels,
      (g, kind) => {
        headrest(g);
        install(g, kind, 0xdccfbc);
      },
      true,
    );
    k.bedding(bedding);
  });
  for (const x of claspCenters()) {
    k.box(ink, [x, 0.614, 1.168], [0.109, 0.048, 0.013], 0.006, 'rubber');
    k.box(0x505451, [x, 0.614, 1.176], [0.097, 0.043, 0.008], 0.003, 'anodised');
    k.box(ink, [x, 0.619, 1.179], [0.067, 0.025, 0.004], 0.0019, 'matte');
    for (const s of [-1, 1]) {
      k.box(0x8f9391, [x + s * 0.035, 0.615, 1.185], [0.006, 0.028, 0.014], 0.002, 'alloy');
      k.round(0xb8b9af, [x + s * 0.042, 0.613, 1.18], 0.0038, 0.002, 'chrome', 'z', 0.0033, 12);
      k.round(0x343a40, [x + s * 0.042, 0.613, 1.1812], 0.0019, 0.0006, 'matte', 'z', 0.0019, 6);
    }
    k.round(zinc, [x, 0.624, 1.187], 0.0047, 0.077, 'chrome', 'x', 0.0047, 14);
    k.at([x, 0.611, 1.187], [-0.26, 0, 0], () => {
      k.box(0x69696a, [0, 0, 0], [0.063, 0.022, 0.006], 0.0028, 'anodised');
      k.box(rubber, [0, -0.002, 0.003], [0.049, 0.011, 0.003], 0.001, 'rubber');
      for (let i = -1; i <= 1; i++)
        k.box(0x666967, [0, -0.002 + i * 0.003, 0.0046], [0.046, 0.001, 0.0007], 0, 'anodised');
      k.box(0xdf7438, [-0.026, 0, 0.003], [0.002, 0.017, 0.0008], 0, 'paint');
    });
  }
}
