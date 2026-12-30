import { Group, type Matrix4, Mesh } from 'three/webgpu';
import type { Ship, ShipContext } from './spec';
import { atriumDoors } from './sky-gate-atrium-doors';
import { gardenDetails } from './sky-gate-winter-planting';
import { navigationLight, prows } from './sky-gate-prows';
import { aerial, buildCrown } from './sky-gate-crown';
import { fans, intakeY, intakeZ } from './sky-gate-inlet';
import { hullReflection } from './sky-gate-reflection';
import { coatings } from './sky-gate-finish';
import { belly, galleries } from './sky-gate-gallery';
import { buildHull, livery } from './sky-gate-hull';
import { spine } from './sky-gate-spine';
import { sponsons } from './sky-gate-sponsons';
import { quarters } from './sky-gate-quarters';
import { drives, impeller, propulsors, shaftY, shaftZ } from './sky-gate-turbines';
import { poolSocket, poolSuite } from './sky-gate-pavilion';
import { concourse } from './sky-gate-concourse';
import { viaducts } from './sky-gate-viaducts';
import { auxiliaries, auxiliaryFan, outriggers } from './sky-gate-outriggers';
import { Works } from './sky-gate-works';
import { apronShift, hullShift, spanX } from './sky-gate-span';
import { arcadeDetails } from './sky-gate-districts';
import { verandaSets } from './sky-gate-veranda-sets';
import { terraceDetails } from './sky-gate-loggias';
import { airside } from './sky-gate-airside';

export function buildShip(ctx: ShipContext): Ship {
  const glass = hullReflection(ctx);
  const paint = coatings(ctx, glass);
  const half = new Works('hull');
  const loggias: Matrix4[] = [];
  buildHull(half, loggias);
  outriggers(half);
  spine(half);
  sponsons(half);
  half.stern((upper) => {
    buildCrown(upper);
    quarters(upper);
  });
  const gardens: Matrix4[] = [];
  const doors: Matrix4[] = [];
  prows(half, loggias, { gardens, doors });
  const parapets: Matrix4[] = [];
  half.cantilever(hullShift, (w) => galleries(w, parapets));
  half.cantilever(apronShift, airside);
  belly(half);
  propulsors(half);
  const starboard = half.finish(ctx, paint);
  glass.bake(starboard);
  const port = starboard.clone();
  port.scale.x = -1;

  const center = new Works('hull');
  poolSocket(center);
  viaducts(center);
  concourse(center);
  aerial(center, 0, 863, 4780, 290);
  for (const side of [-1, 1]) {
    livery(center, side);
    for (const z of [-3280, 3280]) navigationLight(center, side, z);
  }
  const exterior = new Group();
  exterior.name = 'Sky Gate';
  exterior.add(
    center.finish(ctx, paint),
    starboard,
    port,
    poolSuite(ctx, paint),
    poolSuite(ctx, paint, true),
    arcadeDetails(ctx, paint),
    gardenDetails(ctx, paint, gardens),
    atriumDoors(ctx, paint, doors),
    terraceDetails(ctx, paint, loggias),
    verandaSets(ctx, paint, loggias),
    terraceDetails(ctx, paint, parapets, false),
  );
  const wheel = new Works();
  impeller(wheel);
  const rotor = wheel.finish(ctx, paint);
  const rotors: Group[] = [];
  for (const side of [-1, 1]) {
    for (const [x, y, z, r] of auxiliaries) {
      const fan = rotor.clone();
      fan.scale.set(side, 1, 1).multiplyScalar((r * 0.766) / 231);
      fan.position.set(spanX(x) * side, y, z + r * 0.91);
      exterior.add(fan);
      rotors.push(fan);
    }
    for (const x of drives) {
      const fan = rotor.clone();
      fan.scale.x = side;
      fan.position.set(x * side, shaftY, shaftZ);
      exterior.add(fan);
      rotors.push(fan);
    }
  }

  const compressors: Group[] = [];
  for (const side of [-1, 1]) {
    const compressor = (x: number, y: number, z: number, scale: number) => {
      const fan = rotor.clone();
      fan.name = 'Intake fan';
      fan.position.set(x * side, y, z);
      fan.scale.set(scale * side, scale, -scale);
      for (const blade of fan.children)
        if (blade instanceof Mesh) {
          blade.material = paint.alloy;
          blade.name = 'Compressor blades';
        }
      exterior.add(fan);
      compressors.push(fan);
    };
    for (const x of fans) compressor(x, intakeY, intakeZ, 0.764);
    for (const [x, y, z, r] of auxiliaries) {
      compressor(spanX(x), y, z + r * auxiliaryFan.station, (r * auxiliaryFan.radius) / 231);
    }
  }

  return {
    exterior,
    animate(pose) {
      const power = Math.max(0, Math.min(1, pose.throttle));
      for (const fan of rotors) fan.rotation.z += fan.scale.x * pose.dt * (0.16 + power * 0.83);
      for (const fan of compressors)
        fan.rotation.z += fan.scale.x * pose.dt * (0.32 + power * 1.38);
      paint.basin.flow.value = pose.elapsed;
      paint.hot.color.setScalar(0.72 + power * 2.6);
      const blink = ctx.reduceFlashes() ? 0.55 : Math.max(0, Math.cos(pose.elapsed * 3.78)) ** 14;
      paint.pulse.color.setScalar(1.4 + blink * 13);
    },
  };
}
