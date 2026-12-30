import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  positionLocal,
  select,
  uniform,
  vec3,
} from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { Parts } from './room-parts';
import { travelGear } from './elevator-rollers';
import { coachwork } from './elevator-coachwork';
import { panelFinish, planetLight } from './capsule-model-coating';
import { frostCanopy, shell, pressureHull } from './elevator-model-cabin';
import { windowGlass, windowShutters } from './elevator-model-windows';
import { consolePanel } from './elevator-model-console';
import { cabinReflection, doorContact } from './elevator-model-reflection';
import { solarLight, windowBounce } from './elevator-model-sun';
import { riderContact, railContact, stationContact } from './elevator-model-contact';
import { cabinStock } from './elevator-model-fabric';
import { pull } from './elevator-model-trim';
import { cabinEye } from './elevator-shots';
import {
  ElevatorRide,
  captureStroke,
  duration,
  shutterClosure,
  shuttersClosedAt,
  type Park,
} from './elevator-ride';
import { windowArrival } from './elevator-chase';

export type ElevatorState = Pick<
  ElevatorRide,
  | 'elapsed'
  | 'tripTime'
  | 'altitude'
  | 'distanceM'
  | 'lowerAltitude'
  | 'travel'
  | 'speed'
  | 'progress'
  | 'destination'
  | 'stop'
  | 'up'
  | 'selected'
  | 'doors'
  | 'moving'
  | 'arrived'
  | 'remaining'
>;

function coating(ctx: VehicleContext) {
  const {
    mat,
    paint: raw,
    metal,
    strip,
    ray,
  } = panelFinish(ctx, 'Selene · brushed cabin panels', 'car');
  const settled = uniform(0);
  const planet = planetLight(ctx);
  const windows = { limb: planet.limb, opening: uniform(1) };
  const offset = new T.Vector3();
  const shift = uniform(offset).onObjectUpdate(({ object }) => object?.parent?.position ?? offset);
  const p = positionLocal.add(shift);
  const paint = cabinStock(ctx, p, raw);
  const n = normalLocal.normalize();
  const x = p.x.abs(),
    y = p.y,
    z = p.z;
  const sign = select(p.x.lessThan(0), -1, 1);
  const side = float(2.126).sub(x);
  const end = z.add(2.177).min(float(1.701).sub(z));
  const wall = side.min(end).max(0);
  const ceiling = float(2.819).sub(y);
  const corner = side
    .add(n.x.abs().mul(0.5))
    .min(end.add(n.z.abs().mul(0.55)))
    .min(y.min(ceiling).add(n.y.abs().mul(0.5)))
    .smoothstep(-0.052, 0.28);
  const panel = x
    .sub(0.973)
    .max(y.sub(1.514).abs().sub(0.507))
    .max(z.add(2.111).abs().sub(0.079))
    .smoothstep(-0.02, 0.125);
  const clearance = (u: T.Node<'float'>, v: T.Node<'float'>) =>
    u.max(0).pow2().add(v.max(0).pow2()).sqrt();
  const lock = clearance(x.sub(1.122).abs().sub(0.131), y.sub(1.273).abs().sub(0.259));
  const post = clearance(x.sub(0.812).abs().sub(0.052), y.sub(1.188).abs().sub(1.19));
  const trim = lock
    .min(post)
    .smoothstep(0, 0.066)
    .oneMinus()
    .mul(z.sub(1.701).abs().smoothstep(0.002, 0.036).oneMinus());
  const handle = clearance(
    positionLocal.x.abs().sub(pull.x).abs().sub(0.063),
    y.sub(pull.y).abs().sub(0.188),
  )
    .smoothstep(0, 0.057)
    .oneMinus()
    .mul(z.sub(1.873).abs().smoothstep(0.003, 0.025).oneMinus());
  const rider = riderContact(p);
  const shade = corner
    .mul(0.54)
    .add(0.46)
    .mul(panel.mul(0.36).add(0.64))
    .mul(trim.max(handle).mul(-0.44).add(1))
    .mul(doorContact(p))
    .mul(railContact(p))
    .mul(stationContact(p))
    .mul(rider.occlusion);

  const lamp = (u: T.Node<'float'>, v: T.Node<'float'>, strength: number, soft: number) =>
    float(strength).div(u.pow2().add(v.pow2()).add(soft));
  const radial = x.pow2().add(z.add(0.2).pow2()).sqrt();
  const crown = lamp(radial.sub(1), y.sub(2.761), 0.322, 0.633).mul(n.y.mul(0.29).add(0.71));
  const perimeter = lamp(wall, y.sub(2.696), 0.024, 0.034).add(
    lamp(wall, y.sub(0.159), 0.011, 0.02),
  );
  const doorGlow = lamp(x.sub(0.808), z.sub(1.604), 0.033, 0.048).mul(
    y.sub(1.16).abs().smoothstep(0.762, 1.289).oneMinus(),
  );
  const stanchion = lamp(x.sub(2.101), z.add(0.2365).abs().sub(1.427), 0.027, 0.033).mul(
    y.sub(1.835).abs().smoothstep(0.65, 1.19).oneMinus(),
  );
  const consoleLight = lamp(x.sub(1.483), z.add(2.109), 0.039, 0.057).mul(
    y.sub(1.707).abs().smoothstep(0.68, 1.25).oneMinus(),
  );
  const annunciator = lamp(x.sub(1.433), z.sub(1.675), 0.0035, 0.032).mul(
    y.sub(1.361).abs().smoothstep(0.718, 1.05).oneMinus(),
  );
  const sky = windowBounce(p, n, windows);
  const direct = solarLight(ctx, p, n, ray, paint, metal, windows, rider.shadow);
  const indirect = vec3(0.147, 0.155, 0.184)
    .add(sky)
    .add(vec3(0.152, 0.137, 0.109).mul(n.y.max(0)))
    .add(vec3(1, 0.849, 0.662).mul(crown.add(doorGlow).add(stanchion).add(consoleLight)))
    .add(vec3(1, 0.635, 0.337).mul(perimeter))
    .add(mix(vec3(1, 0.59, 0.27), vec3(0.39, 0.98, 0.78), settled).mul(annunciator));

  const emitter = (dx: number, dy: number, dz: number) => vec3(sign.mul(dx), dy, dz).sub(shift);
  const overhead = strip(
    emitter(1.674, 2.752, -0.228),
    vec3(0, 0, 1),
    1.464,
    0.056,
    vec3(3.1, 2.13, 1.27),
  );
  const jamb = strip(
    emitter(0.808, 1.16, 1.604),
    vec3(0, 1, 0),
    0.832,
    0.019,
    vec3(2.79, 2.18, 1.46),
  );
  const frame = (dx: number) =>
    strip(vec3(dx, 1.707, -2.109).sub(shift), vec3(0, 1, 0), 0.718, 0.024, vec3(2.51, 2.25, 1.98));
  const hit = p.add(ray.mul(y.negate().add(2.761).div(ray.y.max(0.015))));
  const ring = hit.x.pow2().add(hit.z.add(0.2).pow2()).sqrt().sub(1).abs();
  const polish = ring.smoothstep(0.015, 0.57).oneMinus().mul(ray.y.smoothstep(0.05, 0.43));
  const nap = attribute('finish', 'vec2')
    .x.smoothstep(0.57, 0.687)
    .mul(metal.smoothstep(0.03, 0.18).oneMinus());
  const reflection = vec3(0.36, 0.31, 0.25)
    .mul(polish)
    .mul(metal.mul(0.48).add(0.087))
    .add(overhead)
    .add(jamb)
    .add(frame(-1.483))
    .add(frame(1.483))
    .add(cabinReflection(ctx, p, ray, paint, metal, windows))
    .mul(nap.mul(-0.79).add(1));

  mat.lights = false;
  mat.fog = false;
  mat.colorNode = paint.mul(0.038).mul(shade);
  mat.emissiveNode = paint
    .mul(indirect)
    .mul(metal.mul(-0.738).add(1))
    .add(reflection)
    .mul(shade)
    .add(direct.mul(shade.mul(0.43).add(0.57)));
  return { mat, settled, windows, planet, track: rider.track };
}

function buildCabin(ctx: VehicleContext, arrival: boolean) {
  const cabin = new T.Group();
  cabin.name = 'Selene · passenger car';
  const finish = coating(ctx);
  function mount(parts: Parts, name: string) {
    const folder = new T.Group();
    folder.name = 'Selene · ' + name;
    const [solid, lit] = parts.meshes(ctx);
    solid!.material = finish.mat;
    solid!.name = finish.mat.name;
    folder.add(solid!);
    if (lit!.geometry.index!.count) {
      frostCanopy(lit!.geometry);
      if (lit!.material instanceof T.MeshBasicMaterial) lit!.material.fog = false;
      folder.add(lit!);
    }
    cabin.add(folder);
    return folder;
  }
  const hull = mount(pressureHull(arrival), 'pressure hull');
  const glass = arrival ? undefined : windowGlass(ctx, finish.windows);
  if (glass) hull.add(glass.mesh);
  const shutters = windowShutters(mount);
  const p = new Parts();
  const leaves = shell(p, arrival).map((panel) => mount(panel, 'sliding door'));
  mount(p, 'cabin structure');
  const instruments = consolePanel(ctx, cabin, finish.windows);
  function open(fraction: number) {
    const stroke = 0.797 * T.MathUtils.clamp(fraction, 0, 1);
    leaves[0]!.position.x = -stroke;
    leaves[1]!.position.x = stroke;
  }
  function animate(state: ElevatorState, outside = false) {
    open(state.doors);
    const closure = shutterClosure(state.tripTime);
    shutters(closure);
    if (glass) {
      glass.mesh.visible = closure < 1;
      glass.chase.value = outside ? 1 : 0;
    }
    finish.windows.opening.value = 1 - closure;
    finish.planet.update(state.altitude);
    finish.settled.value = captureStroke(state.tripTime);
    instruments(state);
  }
  return { cabin, open, animate, limb: finish.planet.limb, track: finish.track };
}

export function createElevatorModel(ctx: VehicleContext) {
  const { cabin, animate, limb, track } = buildCabin(ctx, false);
  const exterior = new T.Group();
  exterior.name = 'Selene · elevator drive';
  let run: ReturnType<typeof travelGear> | undefined;
  return {
    root: cabin,
    track,
    eye: new T.Vector3(0, cabinEye.height, cabinEye.boarding),
    animate(state: ElevatorState, outside = false) {
      animate(state, outside);
      const approaching =
        exterior.parent && state.tripTime >= windowArrival && state.tripTime < shuttersClosedAt;
      if (outside || approaching) {
        if (!run) {
          coachwork(ctx, exterior, limb);
          run = travelGear(ctx, exterior, limb);
        }
        if (!exterior.parent) cabin.add(exterior);
        run(state);
      } else exterior.removeFromParent();
    },
  };
}

export function createArrivalCar(ctx: VehicleContext, destination: 'selene' | Park) {
  const { cabin, open, animate } = buildCabin(ctx, true);
  const ride = new ElevatorRide(destination === 'selene' ? 'sky-gate' : undefined);
  const origin = new T.Vector3();
  ride.board(origin);
  ride.choose(destination);
  ride.depart();
  ride.advance(duration, origin);
  animate(ride);
  return { cabin, open };
}
