import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import { bake, box, decal, disc, frame, screw, type Finishes } from './cockpit-hardware';
import { encoder } from './bridge-encoder';
import type { ShipContext, ShipId } from './spec';
import { director } from './bridge-command-director';
import { specialistGrips } from './bridge-command-grips';
import { shafts, thrustGuide } from './bridge-quadrant';
import { shelf, wristSupport } from './bridge-watch';
import { handled } from './bridge-handling';
import { facePlate } from './bridge-contact';
import { pedestal } from './bridge-footings';
import { gaiter } from './bridge-bellows';

const { scale, eyeZ } = pedestal;
const armZ = 550;
const armY = -80;
const quadrant = { pivot: -834, idle: 0.34, full: -0.38, guide: -605 };

function controls(
  root: THREE.Group,
  m: Finishes,
  ctx: ShipContext,
  glass: THREE.MeshStandardMaterial,
) {
  const thrust = new THREE.Group();
  const stick = new THREE.Group();
  if (ctx.id === 'sky-gate') {
    const { offsets, width, depth } = shafts[ctx.id];
    for (const x of offsets) {
      const sign = Math.sign(x);
      const lever = frame(thrust, [x, -661 - quadrant.pivot, 0]);
      box(lever, m.satin, [0, 26, 0], [width, 413, depth], 7);
      box(lever, m.rubber, [0, 115, 0], [27, 19, 50], 5);
      box(lever, m.satin, [0, 129, 0], [27, 10, 50], 4);
      box(lever, m.carbon, [0, 174, 0], [24, 120, 49], 8);
      box(lever, m.rubber, [0, 244, 0], [74, 76, 83], 20);
      box(lever, m.fascia, [0, 249, 0], [70, 71, 82], 20);
      box(lever, m.accent, [0, 256, 40], [58, 8, 4], 2);
      const cap = box(lever, m.ivory, [0, 269, 28], [66, 9, 38], 4);
      handled(cap, [-6, 4, 2], [26, 7, 22]).rotation.x = -0.28;
      const pivot = frame(lever, [sign * 35, 243, 0], 0, (sign * Math.PI) / 2);
      disc(pivot, m.rubber, [0, 0, 3], 24, 9, 24);
      disc(pivot, m.satin, [0, 0, 8], 16, 5, 24, 14);
      disc(pivot, m.carbon, [0, 0, 11], 9, 3, 8);
      decal(lever, glass, [0, 236, 42], 24, 25, [sign < 0 ? 0 : 48, 448, 48, 48]);
      for (const edge of [-1, 1]) box(lever, m.liner, [edge * 19, 236, 41], [4, 14, 3], 1);
    }
    box(stick, m.satin, [0, 64, 0], [34, 143, 40], 13);
    box(stick, m.rubber, [0, 114, 0], [74, 35, 82], 15);
    const grip = frame(stick, [0, 177, -8], -0.16);
    handled(box(grip, m.grip, [0, 0, 0], [53, 142, 64], 22), [14, -9, 27], [35, 72, 38]);
    box(grip, m.rubber, [0, 66, 0], [78, 62, 73], 18);
    disc(grip, m.carbon, [17, 63, 36], 14, 8, 24);
    handled(disc(grip, m.red, [17, 63, 42], 11, 9, 24, 9), [-2, 2, 5], [10, 11, 7]);
    disc(grip, m.satin, [-13, 72, 37], 13, 9);
    disc(grip, m.carbon, [-13, 72, 43], 11, 10);
    for (const i of [-1, 0, 1]) box(grip, m.liner, [-13, 72 + 5 * i, 48], [14, 2.5, 2], 1);
    const trigger = frame(grip, [0, 38, -37], 0.28);
    box(trigger, m.rubber, [0, 0, 0], [33, 43, 22], 7);
    box(trigger, m.satin, [0, 0, -10], [26, 36, 9], 4);
    for (let i = -1; i <= 1; i++) box(grip, m.rubber, [0, i * 26, 29], [41, 12, 11], 5);
  } else specialistGrips(ctx.id, m, stick, thrust);
  root.add(bake(stick, ctx), bake(thrust, ctx));
  stick.position.set(-0.777, -0.648, -1.14);
  thrust.position.set(0.777, quadrant.pivot * 0.001, -1.14);
  stick.name = 'Port sidestick';
  thrust.name = 'Starboard thrust levers';
  const flex = gaiter(ctx, root, stick);
  const moveSeal = thrustGuide(root, thrust, m, ctx, quadrant.guide - quadrant.pivot);
  return (pose: VehiclePose) => {
    stick.rotation.x = pose.pitch * 0.24;
    stick.rotation.z = -pose.roll * 0.28;
    flex();
    thrust.rotation.x = THREE.MathUtils.lerp(quadrant.idle, quadrant.full, pose.throttle);
    moveSeal();
  };
}

function positioner(
  g: THREE.Group,
  m: Finishes,
  side: number,
  glass: THREE.MeshStandardMaterial,
  id: ShipId,
) {
  const x = side * 777;
  const panel = frame(g, [x, -694, -1158], -Math.PI / 2);
  handled(
    box(panel, m.carbon, [0, 0, 6], [347, 559, 108], 36),
    [-side * 159, -40, 49],
    [24, 229, 22],
    0.78,
  );
  const plate = box(panel, m.faceStock, [0, 0, 51], [311, 528, 36], 16);
  facePlate(
    plate.geometry,
    side < 0 ? 'sidestick' : 'thrust',
    m.liner.color.clone().lerp(m.carbon.color, 0.48),
  );
  box(panel, m.rubber, [0, -18, 69], [218, 235, 22], 10);
  if (side < 0) {
    disc(panel, m.carbon, [0, -18, 77], 110, 17, 48);
    disc(panel, m.satin, [0, -18, 85], 106, 4, 48, 104);
    disc(panel, m.rubber, [0, -18, 87], 100, 4, 48);
  } else {
    if (id !== 'sky-gate') {
      box(panel, m.satin, [0, -15, 80], [id === 'corona' ? 107 : 76, 244, 12], 5);
      box(panel, m.rubber, [0, -15, 88], [id === 'corona' ? 76 : 54, 234, 6], 2);
    }
    for (const s of [-1, 1]) {
      if (id === 'sky-gate') {
        box(panel, m.satin, [39 * s, -15, 80], [44, 231, 9], 4);
        box(panel, m.rubber, [39 * s, -15, 86], [29, 224, 6], 2);
      }
      for (let i = 0; i <= 8; i++) {
        const angle = THREE.MathUtils.lerp(quadrant.idle, quadrant.full, i / 8);
        const y = -18 - (quadrant.guide - quadrant.pivot) * Math.tan(angle);
        box(panel, i === 0 ? m.accent : m.edge, [81 * s, y, 86], [i % 2 === 0 ? 24 : 13, 4, 4]);
        if (s < 0 && i % 2 === 0)
          decal(panel, glass, [-123, y, 70], 41, 24, [96 + 36 * i, 448, 72, 48]);
      }
    }
  }
  for (const s of [-1, 1]) {
    encoder(panel, m, [s * 81, 180, 65], 23, s * (side < 0 ? 0.35 : 0.63));
    const caption = (side < 0 ? 456 : 696) + (s < 0 ? 0 : 120);
    decal(panel, glass, [s * 81, 239, 70], 85, 30, [caption, 448, 120, 48]);
    const index = frame(panel, [s * 81, 180, 69]);
    for (let j = -4; j <= 4; j++) {
      const notch = frame(index, [0, 0, 0], 0, 0, j * 0.49);
      box(notch, m.edge, [0, 35, 1.5], [2.2, j % 2 === 0 ? 10 : 5, 2], 0.7);
    }
  }
  box(panel, m.rubber, [0, -180, 71], [235, 72, 10], 5);
  for (let k = -2; k <= 2; k++) {
    box(panel, m.carbon, [46 * k, -180, 77], [43, 63, 9], 4);
    const cap = box(panel, k === 0 ? m.accent : m.fascia, [46 * k, -180, 86], [36, 54, 17], 6);
    if (k === 0) handled(cap, [3, -9, 8], [16, 18, 11]);
    box(panel, m.rubber, [46 * k, -165, 94], [23, 5, 2], 1);
    box(panel, k === 0 ? m.amber : m.liner, [46 * k, -165, 95], [19, 3, 1], 0.4);
    for (const row of [-1, 0, 1]) {
      const ridge = box(
        panel,
        k === 0 ? m.accent : m.fascia,
        [46 * k, -186 + row * 5, 94.6],
        [23, 2, 2.6],
        0.9,
      );
      if (k === 0) handled(ridge, [3, -3 - row * 5, 0], [16, 18, 11]);
    }
  }
  for (const d of [-1, 1]) for (const b of [-1, 1]) screw(panel, m, d * 138, b * 246, 70);
}

function inspectionDoor(plinth: THREE.Group, m: Finishes) {
  const door = frame(plinth, [0, -1166, -919]);
  box(door, m.rubber, [0, 0, 6], [1057, 727, 24], 12);
  const skin = box(door, m.faceStock, [0, 0, 19], [1020, 702, 31], 15);
  facePlate(skin.geometry, 'inspection', m.carbon.color.clone().lerp(m.fascia.color, 0.46));
  const handle = frame(door, [0, 202, 36]);
  box(handle, m.liner, [0, 0, 0], [260, 90, 22], 11);
  box(handle, m.rubber, [0, 0, 10], [225, 67, 8], 4);
  for (const s of [-1, 1]) {
    box(handle, m.satin, [s * 89, 5, 23], [17, 26, 26], 6);
    for (const e of [-1, 1]) {
      const fastener = frame(door, [s * 451, e * 297, 36]);
      fastener.scale.y = 0.56;
      disc(fastener, m.liner, [0, 0, 0], 23, 8, 20);
      disc(fastener, m.satin, [0, 0, 5], 18, 9, 20, 14);
      box(fastener, m.rubber, [0, 0, 10], [19, 4, 2], 1).rotation.z = s * 0.15;
    }
  }
  box(handle, m.satin, [0, 6, 35], [194, 15, 19], 7);
  box(door, m.liner, [0, -246, 31], [818, 98, 12], 6);
  box(door, m.fascia, [0, -246, 39], [794, 83, 14], 6);
  box(door, m.satin, [0, -214, 46], [782, 12, 8], 3);
}

export function commandTable(
  ctx: ShipContext,
  root: THREE.Group,
  room: THREE.Group,
  m: Finishes,
  glass: THREE.MeshStandardMaterial,
  legends: THREE.MeshStandardMaterial,
  card: THREE.MeshStandardMaterial,
) {
  const z = eyeZ * (1 - scale);
  const plinth = frame(room, [0, 0, z]);
  plinth.scale.set(scale, 1, scale);
  box(plinth, m.liner, [0, -1610, pedestal.z], [pedestal.width, 80, pedestal.depth], 29);
  box(plinth, m.carbon, [0, -1038, pedestal.z], [1348, 1092, 688], 56);
  inspectionDoor(plinth, m);
  for (const sign of [-1, 1]) {
    const strut = frame(plinth, [sign * 643, -1028, -1268]);
    box(strut, m.fascia, [0, 0, 0], [181, 1109, 680], 36);
    box(strut, m.liner, [0, -30, 343], [128, 924, 35], 12);
    box(strut, m.accent, [0, 315, 366], [87, 48, 13], 4);
  }
  const body = frame(room, [0, -30, z]);
  body.scale.setScalar(scale);
  box(body, m.liner, [0, -877, -1245], [1909, 155, 855], 56);
  box(body, m.satin, [0, -811, -1245], [1879, 22, 808], 8);
  box(body, m.carbon, [0, -763, -1457], [1150, 219, 310], 26);
  wristSupport(body, m, ctx);
  box(body, m.fascia, [0, -1091, -905], [1007, 446, 57], 33);
  for (let i = 0; i < 8; i++) {
    box(body, m.rubber, [0, -967 - 34 * i, -869], [781, 21, 18], 4);
    box(body, m.satin, [0, -957 - 34 * i, -860], [754, 4, 7], 2);
  }
  const rests = frame(body, [0, armY, armZ]);
  for (const s of [-1, 1]) {
    box(body, m.liner, [s * 773, -897, -945], [360, 148, 1198], 46);
    const arm = frame(rests, [s * 780, -755, -1245]);
    box(arm, m.satin, [0, -9, 0], [350, 120, 795], 20);
    box(arm, m.rubber, [0, 41, 0], [357, 125, 799], 22);
    shelf(arm, m, ctx.id, s, card);
    positioner(rests, m, s, legends, ctx.id);
  }
  director(body, m, glass, legends, ctx.id);
  const pivots = frame(root, [0, (-30 + armY * scale) * 0.001, (z + armZ * scale) * 0.001]);
  pivots.scale.setScalar(scale);
  return controls(pivots, m, ctx, legends);
}
