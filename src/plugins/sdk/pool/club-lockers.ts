import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { serviceDoors } from './club-doors';
import { waterStation } from './club-water';
import { fittings } from './club-lockers-fittings';
import { kit } from './club-lockers-kit';
import { bevel } from './club-lockers-stock';
import { Parts, type Point } from './furniture-parts';

const pitch = 0.58;
const face = 6.632;
const leaf = 0.268;
const reveal = 0x392920;
const bronze = 0xb48e61;
const heart = 0x875438;

function frame(b: Parts) {
  b.add('teak', heart, bevel(0.419, 0.058, 5.88, 0.007), [6.828, 1.46, 0]);
  b.add('metal', bronze, bevel(0.012, 0.013, 5.866, 0.003), [6.615, 1.449, 0]);
  b.add('teak', 0x643f2c, bevel(0.422, 0.049, 5.88, 0.007), [6.826, 2.628, 0]);
  b.add('metal', bronze, bevel(0.012, 0.011, 5.868, 0.003), [6.615, 2.617, 0]);
  b.add('teak', heart, bevel(0.102, 0.033, 5.856, 0.004), [6.665, 2.386, 0]);
  for (const y of [1.492, 2.367]) {
    b.box('metal', 0x6a5944, [face + 0.024, y, 0], [0.019, 0.006, 5.8]);
    b.box(
      'ceramic',
      0x161d1b,
      [face + 0.024, y + (y > 2 ? -0.003 : 0.003), 0],
      [0.006, 0.002, 5.8],
    );
  }
  for (let i = 0; i <= 10; i++) {
    const z = (i - 5) * pitch;
    b.add('teak', heart, bevel(0.4, 1.022, 0.027, 0.003), [6.834, 2.0, z]);
    b.add('teak', 0xa47250, bevel(0.024, 0.878, 0.036, 0.003), [6.622, 1.929, z]);
    b.add('teak', heart, bevel(0.409, 0.201, 0.036, 0.003), [6.822, 2.503, z]);
    if (i === 0 || i === 10) {
      b.add('teak', heart, bevel(0.421, 1.115, 0.024, 0.004), [
        6.825,
        2.047,
        z + Math.sign(z) * 0.028,
      ]);
    }
  }
}

function vent(b: Parts, z: number) {
  for (let i = 0; i < 5; i++) {
    const g = bevel(0.05, 0.009, 0.544, 0.0025);
    g.rotateZ(0.555);
    b.add('teak', i === 4 ? 0x966441 : 0xbb8052, g, [6.643, 2.423 + i * 0.04, z]);
  }
}

function lining(b: Parts, z: number, open: boolean) {
  if (!open) {
    b.box('teak', 0x413228, [7.026, 2.046, z], [0.024, 1.114, 0.553]);
    return;
  }
  const g = new T.BoxGeometry(0.024, 1.114, 0.553, 1, 12, 10);
  const p = g.getAttribute('position');
  const color = [];
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i),
      u = p.getZ(i);
    const edge = T.MathUtils.smoothstep(0.277 - Math.abs(u), 0, 0.106);
    const cap = T.MathUtils.smoothstep(0.557 - Math.abs(v), 0, 0.175);
    const light = 0.24 + edge * cap * (0.4 + v * 0.36);
    color.push(light, light, light);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  b.add('teak', 0xb37547, g, [7.026, 2.046, z]);
  for (const s of [-1, 1]) {
    b.box('teak', 0x74462b, [6.84, 1.926, z + s * 0.273], [0.345, 0.865, 0.007]);
  }
}

function doors(b: Parts, z: number, n: number, open: boolean, tint: number) {
  const theta = open ? 1.335 : 0;
  const offset = 0.035;
  const dx = leaf * Math.sin(theta) - offset * Math.cos(theta);
  const dz = leaf * Math.cos(theta) + offset * Math.sin(theta);
  const start = z - leaf;
  for (let i = 0; i <= 1; i++) {
    const angle = i ? -theta : theta;
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    function add(
      finish: Parameters<Parts['add']>[0],
      color: number,
      g: T.BufferGeometry,
      [x, y, v]: Point,
    ) {
      b.add(finish, color, g.rotateY(angle), [
        face + 0.024 + i * dx + (x - 0.024 + i * offset) * cos + v * sin,
        y,
        start + i * dz + v * cos - (x - 0.024 + i * offset) * sin,
      ]);
    }
    add('teak', tint, bevel(0.024, 0.854, leaf - 0.006, 0.003), [0.012, 1.93, leaf * 0.5]);
    for (const s of [-1, 1]) {
      const edge = leaf * 0.5 + s * (leaf * 0.5 - 0.016);
      add('teak', heart, bevel(0.011, 0.854, 0.025, 0.0024), [-0.005, 1.93, edge]);
      add('teak', reveal, new T.BoxGeometry(0.002, 0.809, 0.004), [-0.001, 1.93, edge - s * 0.014]);
      add('teak', heart, bevel(0.011, 0.021, leaf - 0.057, 0.002), [
        -0.005,
        1.93 + s * 0.416,
        leaf * 0.5,
      ]);
    }
    if (i === 1) fittings(add, n);
  }
  for (const y of [1.52, 1.925, 2.34]) {
    b.add('metal', bronze, new T.CylinderGeometry(0.005, 0.005, 0.034, 8), [
      face + 0.024 + dx,
      y,
      start + dz,
    ]);
    b.add('metal', bronze, new T.CylinderGeometry(0.005, 0.005, 0.034, 8), [
      face + 0.024,
      y,
      start - 0.003,
    ]);
  }
  for (const y of [1.497, 2.362]) {
    b.add('metal', bronze, new T.CylinderGeometry(0.004, 0.004, 0.018, 10), [
      face + 0.024,
      y,
      start + 2 * dz - 0.004,
    ]);
  }
}

export function addClubLockers(ctx: VehicleContext, room: T.Group, service = false): void {
  const b = new Parts();
  const open = ctx.id === 'corona' ? 5 : ctx.id === 'nadir' ? 3 : 4;
  const tint = ctx.id === 'corona' ? 0xa8562f : ctx.id === 'nadir' ? 0x24648a : 0x257268;
  const wood = [0xb7845a, 0xb07b50, 0xb98159, 0xaf7851, 0xc18b5e];
  frame(b);
  for (let i = 0; i < 10; i++) {
    const z = (i - 4.5) * pitch;
    lining(b, z, i === open);
    vent(b, z);
    doors(b, z, i + 1, i === open, wood[i % wood.length]!);
    if (i === open) kit(b, z, tint);
  }
  if (service) {
    serviceDoors(b);
    b.place(0, -15.07, 0, waterStation);
  }
  const root = b.finish(ctx);
  root.name = 'Pool · changing lockers';
  room.add(root);
}
