import { Group, MathUtils, type Vector3 } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { galleryMaterial } from '../deck/coating';
import { signShop } from '../deck/signage';
import { fitStock } from '../deck/gallery-stock';
import {
  Joinery,
  ink,
  iron,
  steel,
  brass,
  walnut,
  ivory,
  charcoal,
  tint,
  type Stock,
} from '../deck/joinery';
import { station } from '../deck/plan';
import { transferShadow } from './swim-transfer';

const centre = station.liftX;
const shift = 3.45;
const wash: Stock = [0xffe9cc, 0.35, 0, 0, 2.327];
const signal: Stock = [0x9edaed, 0.228, 0, 0, 1.407];
const nickel: Stock = [0xa39987, 0.481, 0.659];
const chestnut: Stock = [0xa96944, 0.467, 0.025, 1];
const terrazzo: Stock = [0x726c64, 0.278, 0.047, 4];

function sign(ctx: VehicleContext, root: Group, z: number, y: number, width: number) {
  signShop(ctx.bag, root).face(
    [0, y, z],
    width,
    width / 7.13,
    Math.PI,
    (c, w, h) => {
      const surface = c.createLinearGradient(0, 0, 0, h);
      surface.addColorStop(0, '#132326');
      surface.addColorStop(0.274, '#243b3d');
      surface.addColorStop(1, '#0d191d');
      c.fillStyle = surface;
      c.fillRect(0, 0, w, h);
      c.lineWidth = h * 0.009;
      c.strokeStyle = '#c9ad78';
      c.strokeRect(0.055 * h, 0.055 * h, w - 0.11 * h, h - 0.11 * h);
      c.fillStyle = '#fff0d2';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '500 ' + h * 0.534 + 'px Georgia, serif';
      c.fillText('CABINS / LIFT', w * 0.585, h * 0.526, w * 0.681);
      c.translate(h * 1.087, h * 0.315);
      c.scale(h, h);
      c.strokeStyle = c.fillStyle = '#ffdc9e';
      c.lineCap = 'round';
      c.lineWidth = 0.047;
      c.beginPath();
      c.moveTo(0, -0.018);
      c.lineTo(0, 0.411);
      c.moveTo(0, 0.301);
      c.lineTo(0.69, 0.301);
      c.lineTo(0.69, 0.411);
      c.stroke();
      c.beginPath();
      c.arc(0.149, 0.158, 0.072, 0, 2 * Math.PI);
      c.roundRect(0.267, 0.087, 0.444, 0.153, [0.042, 0.121, 0, 0]);
      c.fill();
    },
    1.29,
  );
}

function entry(k: Joinery, s: number) {
  const z = 9.906 + shift;
  const x = centre + s * 0.553;
  k.block(ink, [x, 1.38, z], [1.106, 2.732, 0.057], 0.005);
  for (const face of [-1, 1]) {
    const depth = (d: number) => z + face * d;
    for (let i = 0; i < 6; i++) {
      const at = centre + s * (0.09 + (i + 0.5) * 0.166);
      k.block(
        tint(chestnut, 0.961 + 0.06 * Math.cos(i * 8.175 + s)),
        [at, 1.415, depth(0.029)],
        [0.163, 2.571, 0.011],
        0.0018,
      );
    }
    k.block(iron, [centre + 0.051 * s, 1.38, depth(0.03)], [0.069, 2.692, 0.015], 0.005);
    k.block(brass, [centre + 0.081 * s, 1.38, depth(0.036)], [0.009, 2.689, 0.004], 0.001);
    k.block(steel, [centre + 0.012 * s, 1.38, depth(0.03)], [0.008, 2.698, 0.005]);
    k.block(brass, [x, 0.077, depth(0.033)], [1.06, 0.092, 0.012], 0.003);
    k.block(ink, [x, 2.709, depth(0.034)], [1.072, 0.014, 0.007]);
    const handle = centre + 0.17 * s;
    k.block(brass, [handle, 1.215, depth(0.035)], [0.084, 0.39, 0.009], 0.004);
    k.block(ink, [handle, 1.215, depth(0.04)], [0.065, 0.368, 0.005], 0.002);
    k.block(signal, [handle, 1.215, depth(0.043)], [0.009, 0.191, 0.003], 0.001);
    for (const m of [-1, 1])
      k.pin(
        steel,
        [handle, 1.215 + 0.153 * m, depth(0.04)],
        [handle, 1.215 + 0.153 * m, depth(0.043)],
        0.005,
        8,
      );
  }
}

function rails(k: Joinery, s: number) {
  const x = centre + s * 1.287;
  const wall = centre + s * 1.423;
  const y = 0.86;
  k.pin([walnut[0], 0.241, 0.03, 1], [x, y, 13.895], [x, y, 16.455], 0.025, 24);
  for (const z of [13.92, 16.43]) {
    k.pin(brass, [x, y, z - 0.03], [x, y, z + 0.03], 0.028, 24);
    k.pin(steel, [x, y, z - 0.014], [x, y, z + 0.014], 0.029, 24);
  }
  for (const z of [14.112, 15.163, 16.231]) {
    k.pin(iron, [wall, y - 0.067, z], [wall - 0.031 * s, y - 0.067, z], 0.048, 24);
    k.pin(brass, [wall - 0.024 * s, y - 0.067, z], [x, y - 0.067, z], 0.014);
    k.pin(brass, [x, y - 0.081, z], [x, y - 0.016, z], 0.014);
    k.pin(brass, [x, y, z - 0.015], [x, y, z + 0.015], 0.028, 24);
    k.pin(iron, [x, y - 0.065, z], [x - 0.018 * s, y - 0.065, z], 0.006, 10);
  }
}

function lining(k: Joinery, ship: string) {
  const x = centre;
  const skin: Stock =
    ship === 'sky-gate'
      ? [0x93999a, 0.46, 0.48]
      : ship === 'nadir'
        ? [0x93a19c, 0.361, 0.06, 4]
        : ivory;
  k.block(ink, [x, -0.061, 15.185], [2.987, 0.092, 3.34]);
  k.block(iron, [x, 3.035, 15.173], [3.004, 0.072, 3.359]);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const u = (i - 1.5) * 0.721;
      const z = 13.535 + (j + 0.5) * 0.813;
      k.block(
        tint(terrazzo, 0.98 + 0.054 * Math.sin(i * 3.05 + j * 41.13)),
        [x + u, -0.015, z],
        [0.717, 0.038, 0.809],
        0.003,
      );
    }
  k.block(ink, [x, 2.821, 13.734], [2.971, 0.408, 0.217], 0.011);
  k.block(brass, [x, 2.643, 13.842], [2.871, 0.023, 0.012], 0.004);
  k.block(iron, [x, 2.985, 15], [2.348, 0.052, 1.293], 0.014);
  k.block(brass, [x, 2.963, 15], [2.278, 0.017, 1.205], 0.006);
  k.block(wash, [x, 2.953, 15], [2.164, 0.018, 1.112], 0.008);
  for (const s of [-1, 1]) {
    const a = x + 1.451 * s;
    k.block(iron, [a, 1.5, 15.197], [0.088, 3.018, 3.111], 0.01);
    k.block(iron, [x + 1.272 * s, 1.368, 13.759], [0.381, 2.745, 0.179], 0.005);
    k.block(brass, [x + 1.096 * s, 1.349, 13.824], [0.029, 2.709, 0.065], 0.006);
    k.block(signal, [x + 1.112 * s, 1.315, 13.849], [0.015, 2.148, 0.008], 0.003);
    for (let i = 0; i < 5; i++) {
      const z = 13.823 + (i + 0.5) * 0.572;
      k.block(
        tint(skin, 0.928 + 0.067 * Math.sin(i * 11.54 + s)),
        [a - 0.034 * s, 1.574, z],
        [0.056, 2.721, 0.565],
        0.005,
      );
      k.block(walnut, [a - 0.043 * s, 0.607, z], [0.045, 0.89, 0.566], 0.004);
    }
    k.block(iron, [a - 0.051 * s, 0.094, 15.207], [0.12, 0.196, 2.859], 0.011);
    k.block(brass, [a - 0.096 * s, 0.185, 15.207], [0.045, 0.014, 2.853], 0.004);
    k.block(iron, [a - 0.056 * s, 1.068, 15.207], [0.074, 0.054, 2.857], 0.006);
    k.block(brass, [a - 0.092 * s, 1.062, 15.207], [0.017, 0.012, 2.849], 0.004);
    k.block(iron, [a - 0.053 * s, 2.964, 15.16], [0.149, 0.113, 2.894], 0.009);
    k.block(wash, [a - 0.087 * s, 2.911, 15.168], [0.057, 0.017, 2.693], 0.006);
    k.block(iron, [x + 0.815 * s, 0.005, 15.083], [0.079, 0.011, 2.835], 0.003);
    k.block(brass, [x + 0.815 * s, 0.009, 15.083], [0.018, 0.006, 2.84], 0.002);
    rails(k, s);
  }
}

function callStation(k: Joinery) {
  const x = centre - 1.244;
  k.block(iron, [x, 1.253, 16.517], [0.161, 0.442, 0.035], 0.012);
  k.block(brass, [x, 1.253, 16.502], [0.148, 0.421, 0.012], 0.005);
  k.block(charcoal, [x, 1.253, 16.494], [0.137, 0.408, 0.011], 0.004);
  for (const y of [1.074, 1.43])
    for (const s of [-1, 1]) k.disc(steel, [x + s * 0.049, y, 16.488], 0.0037, 0.003, false);
  k.disc(steel, [x, 1.194, 16.484], 0.043, 0.013, false);
  k.disc(signal, [x, 1.194, 16.475], 0.035, 0.008, false);
  k.disc(nickel, [x, 1.194, 16.471], 0.03, 0.008, false, 0.031);
  for (const s of [-1, 1]) {
    const u = x + s * 0.024;
    const tip = 1.351 + s * 0.036;
    k.pin(signal, [u, 1.351 - s * 0.036, 16.487], [u, tip, 16.487], 0.003);
    for (const side of [-1, 1])
      k.pin(signal, [u + side * 0.017, tip - s * 0.018, 16.487], [u, tip, 16.487], 0.003);
  }
  for (const y of [1.107, 1.115, 1.123]) k.block(steel, [x, y, 16.488], [0.059, 0.003, 0.005]);
}

function lift(k: Joinery) {
  const x = centre;
  k.block(ink, [x, 1.501, 16.689], [2.957, 3.039, 0.115]);
  k.block(walnut, [x, 2.702, 16.602], [2.967, 0.665, 0.09], 0.009);
  k.block(iron, [x, 2.335, 16.533], [1.938, 0.329, 0.117], 0.018);
  k.block(brass, [x, 2.335, 16.48], [1.878, 0.286, 0.045], 0.008);
  k.block(iron, [x, 2.539, 16.483], [1.978, 0.091, 0.221], 0.011);
  k.block(wash, [x, 2.496, 16.416], [1.768, 0.013, 0.038], 0.006);
  k.block(brass, [x, 2.526, 16.369], [1.972, 0.017, 0.016], 0.004);
  k.block(steel, [x, 0.002, 16.528], [2.142, 0.013, 0.198], 0.002);
  k.block(ink, [x, 0.009, 16.51], [2.138, 0.004, 0.029]);
  callStation(k);
  for (const s of [-1, 1]) {
    const post = x + s * 1.054;
    const leaf = x + s * 0.491;
    k.block(walnut, [x + s * 1.238, 1.245, 16.59], [0.431, 2.526, 0.121], 0.017);
    k.block(iron, [post, 1.094, 16.546], [0.152, 2.188, 0.169], 0.017);
    k.block(steel, [post - 0.018 * s, 1.092, 16.475], [0.085, 2.176, 0.051], 0.008);
    k.block(signal, [post - 0.021 * s, 1.128, 16.449], [0.013, 1.828, 0.013], 0.004);
    k.block(nickel, [leaf, 1.095, 16.593], [0.969, 2.146, 0.098], 0.009);
    k.block(steel, [x + s * 0.031, 1.096, 16.545], [0.031, 2.147, 0.02], 0.004);
    k.block(ink, [x + s * 0.057, 1.096, 16.544], [0.013, 2.142, 0.013], 0.003);
    k.block(iron, [leaf, 0.132, 16.547], [0.921, 0.191, 0.019], 0.007);
    k.block(steel, [leaf, 0.131, 16.537], [0.88, 0.16, 0.01], 0.004);
    k.block(brass, [leaf, 0.269, 16.544], [0.922, 0.009, 0.011], 0.003);
    const inset = x + s * 0.512;
    k.block(iron, [inset, 1.068, 16.544], [0.88, 0.039, 0.011], 0.003);
    k.block(brass, [inset, 1.073, 16.539], [0.874, 0.018, 0.006], 0.002);
    k.block(brass, [inset, 1.056, 16.539], [0.874, 0.005, 0.006], 0.001);
  }
}

function vestibule(ctx: VehicleContext, world: Group) {
  const root = new Group(),
    frame = new Group();
  root.name = 'Pool · cabin transfer';
  root.position.set(-centre, 0, -shift);
  world.add(root);
  root.add(frame);
  const lights = { card: 0, lift: 0, salon: true };
  const material = galleryMaterial(ctx, lights);
  transferShadow(world, material, centre, shift);
  const bake = (parts: Joinery, group: Group, name: string) => {
    const mesh = parts.bake(ctx, group, material, name);
    if (mesh) fitStock(mesh, ctx.id === 'sky-gate');
  };
  const k = new Joinery();
  lining(k, ctx.id);
  lift(k);
  bake(k, frame, 'Pool · transfer enclosure');
  sign(ctx, world, 9.672, 2.966, 2.165);
  sign(ctx, world, 13.005, 2.335, 1.832);
  function door(s: number) {
    const leaf = new Group(),
      parts = new Joinery();
    root.add(leaf);
    entry(parts, s);
    bake(parts, leaf, 'Pool · sliding panel ' + s);
    return leaf;
  }
  return { left: door(-1), right: door(1) };
}

const passage = 1.084;
const end = 12.79;

export function poolReturn(ctx: VehicleContext, world: Group) {
  const { left, right } = vestibule(ctx, world);
  let opening = 0;
  let travel = 0;
  let requested = false;
  let inside = false;
  function pose() {
    opening = MathUtils.smoothstep(travel, 0, 1);
    right.position.x = opening * passage;
    left.position.x = -right.position.x;
  }
  return {
    reset(arrival: boolean) {
      inside = requested = arrival;
      travel = arrival ? 1 : 0;
      pose();
    },
    step(dt: number, local: Vector3) {
      const x = Math.abs(local.x),
        z = local.z;
      const floor = local.y > 0.5 && local.y < 2.38;
      inside = floor && z >= 10.47 && z <= end && x <= 1.035;
      if (floor && ((z > 7.88 && x < 1.461) || (z > 9.38 && x < 1.86))) requested = true;
      else if (!floor || z < 7.495 || x > 1.91) requested = false;
      travel = MathUtils.clamp(travel + Math.max(0, dt) * (requested ? 1 / 0.63 : -1 / 0.84), 0, 1);
      pose();
    },
    facing(local: Vector3, yaw: number) {
      if (local.z > 9.448) return true;
      if (local.z < 6.35 || Math.abs(local.x) > 1.25 || Math.cos(yaw) > -0.5) return false;
      return Math.abs(local.x + (9.91 - local.z) * Math.tan(yaw)) < 1.41;
    },
    clear(x: number, z: number) {
      if (z > end) return false;
      const width = 0.805 + 0.23 * MathUtils.smoothstep(z, 10.455, 10.88);
      if (Math.abs(x) > width) return false;
      return z < 9.536 || z > 10.281 || Math.abs(x) + 0.273 <= opening * passage;
    },
    get atDoor() {
      return inside;
    },
    get opening() {
      return opening;
    },
  };
}
