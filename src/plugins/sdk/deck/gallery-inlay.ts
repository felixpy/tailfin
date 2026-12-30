import { Group, type Material } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { shipNames } from '../orbital-names';
import { brass, ink, iron, steel, Joinery, type Stock } from './joinery';
import { fitStock } from './gallery-stock';
import { archStations, seats, station } from './plan';
import { sconce } from './gallery-light';
import { signShop } from './signage';
import { rosette } from './gallery-plant';

const satin: Stock = [0x8b775c, 0.334, 0.8];
const binding: Stock = [0x355451, 0.592, 0.035, 3];
const lip: Stock = [0x433b2e, 0.367, 0.68];
const cove: Stock = [0xffdca1, 0.364, 0, 0, 1.41];

function gallerySigns(k: Joinery) {
  const x = station.liftX,
    z = station.liftEnd - 0.163;
  k.block(iron, [x, 1.694, z + 0.02], [2.701, 0.732, 0.031], 0.012);
  k.block(ink, [x, 1.694, z + 0.01], [2.582, 0.621, 0.013], 0.004);
  for (const s of [-1, 1]) {
    const upright = x + s * 1.749;
    k.block(iron, [upright, 1.517, 16.565], [0.072, 2.625, 0.078], 0.009);
    k.block(satin, [upright, 1.477, 16.526], [0.013, 2.465, 0.016], 0.004);
    k.block(iron, [upright, 0.893, 14.908], [0.064, 0.037, 3.375], 0.007);
    k.block(lip, [upright, 0.879, 14.908], [0.065, 0.011, 3.373], 0.004);
    for (const y of [0.292, 1.047, 2.613]) {
      k.pin(steel, [upright, y, 16.533], [upright, y, 16.517], 0.0085, 12, 0.007);
    }
    const spacing = (station.liftEnd - station.gallery) / 7;
    for (let j = 1; j < 7; j++) {
      const seam = station.gallery + spacing * j;
      k.block(lip, [x + s * 1.782, 1.796, seam], [0.011, 1.793, 0.008], 0.002);
    }
    k.block(satin, [x + 1.292 * s, 1.694, z - 0.005], [0.026, 0.634, 0.023], 0.004);
    k.block(brass, [x, 1.694 + s * 0.315, z - 0.004], [2.607, 0.015, 0.019], 0.004);
    for (const a of [-1, 1]) {
      const dx = x + s * 1.324,
        dy = 1.694 + a * 0.331;
      k.pin(satin, [dx, dy, z + 0.006], [dx, dy, z - 0.003], 0.011, 16, 0.008);
      k.block(ink, [dx, dy, z - 0.003], [0.011, 0.002, 0.0014]);
    }
  }
  k.block(iron, [x, 2.089, z - 0.034], [2.707, 0.072, 0.116], 0.013);
  k.block(brass, [x, 2.081, z - 0.087], [2.69, 0.013, 0.016], 0.005);
  k.block(cove, [x, 2.05, z - 0.052], [2.556, 0.01, 0.036], 0.004);
  k.block(ink, [0, 1.96, 12.644], [3.971, 1.598, 0.036], 0.009);
  k.block(iron, [0, 0.043, 12.491], [4.584, 0.086, 0.904], 0.019);
  k.block(satin, [0, 0.078, 12.484], [4.588, 0.019, 0.909], 0.006);
  for (const side of [-1, 1]) {
    k.block(brass, [0, 1.96 + side * 0.794, 12.626], [3.986, 0.012, 0.015], 0.004);
    k.block(brass, [side * 1.982, 1.96, 12.626], [0.014, 1.587, 0.015], 0.004);
  }
}

function assembly(k: Joinery) {
  for (const z of archStations)
    for (const s of [-1, 1]) {
      const x = s * 1.628;
      k.block(iron, [x, 2.369, z], [0.254, 0.086, 0.237], 0.014);
      k.block(satin, [x, 2.36, z], [0.26, 0.013, 0.241], 0.004);
      for (const hand of [-1, 1]) {
        k.pin(
          satin,
          [s * 1.618, 2.383, z + hand * 0.112],
          [s * 1.618, 2.383, z + hand * 0.121],
          0.0088,
          8,
          0.0077,
        );
        const y = sconce.y + hand * 0.146;
        k.disc(iron, [s * sconce.x, y, z], 0.0729, 0.003);
        k.disc(brass, [s * sconce.x, y - hand * 0.009, z], 0.073, 0.002);
        const postY = 0.746;
        for (const delta of [-0.033, 0.033]) {
          const sx = s * 1.667 + delta;
          k.pin(
            steel,
            [sx, postY + 0.036, z + hand * 0.092],
            [sx, postY + 0.036, z + hand * 0.107],
            0.0052,
            12,
            0.0046,
          );
          k.block(ink, [sx, postY + 0.036, z + hand * 0.107], [0.0064, 0.0011, 0.001]);
        }
      }
      k.block(iron, [s * 1.642, 0.095, z], [0.225, 0.184, 0.186], 0.019);
      k.block(satin, [s * 1.642, 0.176, z], [0.229, 0.012, 0.189], 0.005);
    }
}

function readingSeats(k: Joinery) {
  for (const { x, z } of seats) {
    const side = Math.sign(x);
    for (const hand of [-1, 1]) {
      const end = z + hand * 1.53;
      const tangent = end + hand * 0.069;
      k.block(lip, [x, 0.244, end], [1.16, 0.067, 0.051], 0.009);
      for (const u of [-0.443, 0.443]) {
        k.pin(
          brass,
          [x + u, 0.589, tangent - hand * 0.003],
          [x + u, 0.589, tangent + hand * 0.002],
          0.009,
          12,
          0.007,
        );
        k.pin(
          ink,
          [x + u, 0.589, tangent + hand * 0.0017],
          [x + u, 0.589, tangent + hand * 0.0025],
          0.0025,
          6,
        );
      }
    }
    for (const j of [-1, 0, 1]) {
      const seat = z + j * 1.005;
      for (const end of [-1, 1]) {
        const welt = (dx: number, dz: number) => [x - side * dx, 0.389, seat + end * dz] as const;
        k.pin(binding, welt(0.627, 0.432), welt(0.627, 0.441), 0.0036, 9);
        k.pin(binding, welt(0.627, 0.439), welt(0.61, 0.481), 0.0036, 9);
        if (j === end) continue;
        k.pin(binding, welt(0.611, 0.479), welt(0.57, 0.496), 0.0036, 9);
        k.pin(binding, welt(0.573, 0.496), welt(-0.234, 0.496), 0.0036, 9);
      }
    }
  }
}

export function escutcheon(k: Joinery, side: number) {
  const x = side * 0.04;
  for (const face of [-1, 1]) {
    k.hoop(satin, [x, 1.21, face * 0.099], 0.032, 0.0026);
    k.hoop(steel, [x, 1.21, face * 0.096], 0.043, 0.0018);
    for (const hand of [-1, 1]) {
      const at = x + 0.053 * hand;
      k.block(lip, [at, 1.188, face * 0.088], [0.002, 0.272, 0.002], 0.0007);
    }
  }
}

function folio(ctx: VehicleContext, room: Group, id: 'corona' | 'sky-gate') {
  const ship = shipNames[id];
  const { face } = signShop(ctx.bag, room);
  face(
    [-1.632, 1.082, 12.361],
    0.395,
    0.251,
    Math.PI - 0.107,
    (c, w, h) => {
      c.save();
      c.scale(w / 512, h / 324);
      const foil = c.createLinearGradient(1, 0, 428, 324);
      foil.addColorStop(0, '#a98c5d');
      foil.addColorStop(0.55, '#ebcd88');
      foil.addColorStop(1, '#8a7143');
      c.strokeStyle = c.fillStyle = foil;
      c.lineWidth = 2;
      c.strokeRect(12, 11, 488, 302);
      c.lineWidth = 1;
      c.strokeRect(18, 17, 476, 290);
      c.textAlign = 'center';
      c.font = '29px Georgia,serif';
      c.fillText(ship.name.en.toUpperCase(), 256, 223);
      c.font = '17px Menlo,monospace';
      c.fillText('CELESTIAL ATLAS', 256, 257);
      c.translate(256, 121);
      for (const radius of [13, 39, 57, 61]) {
        c.beginPath();
        c.ellipse(0, 0, radius, 57, -0.31, 0, Math.PI * 2);
        c.stroke();
      }
      c.beginPath();
      c.ellipse(0, 0, 80, 19, 0.36, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    },
    0.78,
    true,
  );
}

export function inlay(ctx: VehicleContext, room: Group, hall: Material, id: 'corona' | 'sky-gate') {
  const fittings = new Group();
  fittings.name = 'Gallery · removable trim';
  room.add(fittings);
  const k = new Joinery();
  gallerySigns(k);
  assembly(k);
  readingSeats(k);
  rosette(k);
  folio(ctx, room, id);
  const trim = k.bake(ctx, fittings, hall, 'Escutcheons, ferrules and sign housings');
  if (trim) {
    trim.castShadow = trim.receiveShadow = false;
    fitStock(trim, id === 'sky-gate');
  }
}
