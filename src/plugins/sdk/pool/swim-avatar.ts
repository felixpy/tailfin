import {
  Bone,
  Group,
  Matrix3,
  Matrix4,
  MathUtils,
  MeshStandardNodeMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Node,
} from 'three/webgpu';
import {
  attribute,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  select,
  uint,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import type { VehicleContext, Model } from '../index';
import { joint } from '../model';
import { bindWaterCrew } from './water-crew';
import { entryWater } from './entry-water';
import { refractingSolid } from './refracting-solid';
import { boardGait } from './board-gait';
import { diveRig, type DivePose } from './diver';
import { boardApproach } from './board-route';
import { swimWake } from './swim-wake';
import { swimClearance } from './swim-clearance';
import { shellDimensions } from './shell-dimensions';
import { clamber } from './swim-exit';
import { swimStroke } from './swim-stroke';
import { loungePose } from './lounge-pose';
import type { Lounger } from './lounge-plan';
import { poolIrradiance, waterLight } from './irradiance';
import { immersedDaylight } from './shell-caustic';
import type { poolMotion } from './swim-motion';
import { waterDatum as water } from './pool-entry';
import { poolPrecision } from './precision';
import { roomGloss } from './shell-finish';
import { roomShade } from './shell-light';
import { boardIllumination } from './tower-light';
import { swimContact } from './swim-contact';
import { transferReceiver } from './swim-transfer';
import { bindSwimSkin } from './swim-skin';
import { loungeContact } from './lounge-contact';
import { lookAhead, turnGaze } from './swim-gaze';
import { swimmerFilm } from './rescue-suit';

const { smoothstep, clamp, damp, lerp } = MathUtils;
const { cos, sin, atan2 } = Math;
const edge = (x: number, z: number) => Math.min(3.8 - Math.abs(x), z + 9, 6 - z);
export type Swimmer = ReturnType<typeof poolMotion>;

function isSwimSkin(node: unknown): node is SkinnedMesh & { material: MeshStandardNodeMaterial } {
  return node instanceof SkinnedMesh && node.material instanceof MeshStandardNodeMaterial;
}

function shade(model: Model, ctx: VehicleContext) {
  const first = uniform(0),
    day = uniform(1),
    toRoom = uniform(new Matrix4()),
    basis = uniform(new Matrix3());
  const mesh = model.byName.get('Streamline');
  if (!isSwimSkin(mesh)) throw Error('Missing swim skin');
  const m = mesh.material;
  const id = attribute('skinIndex', 'uvec4').x;
  const arm = mesh.skeleton.bones.flatMap((part, i) =>
    /^(?:Arm|Elbow|ElbowFold|Wrist|Forearm|Palm|(?:Index|Middle|Little|Ring|Thumb)[123])[LR]$/.test(
      part.name,
    )
      ? [id.equal(uint(i))]
      : [],
  );
  const mask = varying(
    select(
      arm.reduce((a, b) => a.or(b)),
      1,
      0,
    ),
  );
  m.maskNode = first.lessThan(0.5).or(mask.greaterThan(0.5));
  m.contextNode = poolPrecision();
  const contact = swimContact(mesh, mask);
  const support = loungeContact(ctx).bind(mesh.skeleton);
  bindSwimSkin(mesh);
  const albedo = m.colorNode as Node<'vec3'>;
  const p = toRoom.mul(vec4(positionLocal, 1)).xyz;
  refractingSolid(m, p, basis, entryWater(ctx).level);
  const n = basis.mul(normalLocal).normalize();
  const light = poolIrradiance(ctx, n, day, p);
  const pale = vec3(0.274, 0.331, 0.42)
    .mul(day)
    .add(vec3(0.132, 0.098, 0.087));
  const submerged = p.y.smoothstep(water - 0.041, water + 0.025).oneMinus();
  const nearest = vec3(p.x.clamp(-3.53, 3.53), water, p.z.clamp(-8.73, 5.73)).sub(p);
  const distance = nearest.dot(nearest);
  const facing = n.dot(nearest).div(distance.add(0.24).sqrt()).mul(0.67).add(0.33).clamp();
  const reach = facing.mul(day.mul(0.74).add(0.26)).div(distance.mul(0.42).add(1));
  const under = vec3(0.048, 0.178, 0.269).mul(submerged);
  const reflected = vec3(0.047, 0.164, 0.172).mul(reach);
  const board = ctx.id === 'selene' ? boardIllumination(p, n) : vec3(0);
  const bounce = light.diffuse(pale).add(under).add(reflected).add(board);
  const rough = m.roughnessNode as Node<'float'>;
  m.roughnessNode = mix(rough, rough.mul(0.68).add(0.32), submerged);
  const { sun } = waterLight(ctx);
  const depth = p.y.negate().add(water).max(0);
  const { run, irradiance } = immersedDaylight(ctx, n, p, day, sun);
  const transmission = vec3(-0.254, -0.082, -0.051).mul(run).exp();
  const fill = n.y.mul(0.46).add(0.56).mul(depth.smoothstep(0.01, 0.13));
  const caustics = irradiance.mul(fill.mul(4.6).add(0.82));
  const surface = m.normalNode as Node<'vec3'>;
  const gloss = roomGloss(
    shellDimensions(ctx).height,
    surface,
    rough.mul(0.58).add(0.291),
    day,
    vec3(0.029),
    p,
    basis,
  );
  const polished = rough.smoothstep(0.33, 0.62).oneMinus();
  const lightFilm = polished.mul(0.42).add(0.091).mul(submerged.mul(-0.927).add(1));
  const highlight = gloss.div(gloss.mul(10.9).add(1)).mul(lightFilm);
  const cosine = surface.dot(positionViewDirection).abs().clamp();
  const rim = cosine.oneMinus().pow2();
  const broad = rim.mul(0.042).add(0.006).mul(polished.mul(-0.37).add(1));
  const film = swimmerFilm(m);
  const reflectedView = reflect(positionViewDirection.negate(), surface);
  const ray = basis.mul(vec4(reflectedView, 0).mul(modelViewMatrix).xyz).normalize();
  const orbital = ctx.id === 'selene';
  const aperture = (target: Node<'vec3'>) =>
    ray.dot(target.sub(p).normalize()).clamp().pow2().pow2();
  const front = aperture(vec3(0, orbital ? 6.1 : 2.8, -9.82));
  const panes = orbital ? front : front.max(aperture(vec3(-7.119, 2.94, p.z.clamp(-7.6, 5.25))));
  const sky = ray.y.smoothstep(-0.32, 0.81);
  const skin = film.x.mul(sky.mul(0.046).add(panes.pow2().mul(0.076))).mul(rim.mul(0.8).add(0.67));
  const hair = film.y.mul(sky.mul(0.019).add(panes.mul(0.014)).add(0.006));
  const sheen = skin.add(hair).add(film.z.mul(0.197)).mul(submerged.oneMinus());
  const coat = bounce
    .div(bounce.add(0.28))
    .add(vec3(0.268, 0.309, 0.353).mul(day))
    .mul(sheen);
  const transfer = orbital
    ? undefined
    : transferReceiver({
        ship: ctx.id,
        p,
        n: mix(
          n,
          basis.mul(vec4(surface, 0).mul(modelViewMatrix).xyz).normalize(),
          0.65,
        ).normalize(),
        ray,
        albedo,
        film,
        rough,
        rim,
        day,
      });
  const poolWeight = transfer?.poolWeight ?? 1;
  m.colorNode = albedo
    .mul(roomShade(ctx, p))
    .mul(transmission)
    .mul(contact.fingers)
    .mul(poolWeight);
  m.aoNode = contact.exposure.mul(mix(0.65, 1, light.occlusion));
  const pool = albedo.add(broad).mul(bounce.add(caustics)).add(highlight).add(coat);
  m.emissiveNode = pool
    .mul(poolWeight)
    .add(transfer?.light ?? 0)
    .mul(contact.exposure);
  const correction = new Matrix4();
  return (root: Group, fp: boolean, resting = false) => {
    first.value = fp ? 1 : 0;
    transfer?.update(root);
    day.value = smoothstep(ctx.lighting.sunElevation, -8, 15);
    model.scene.updateWorldMatrix(true, true);
    contact.update(resting);
    correction.copy(root.parent?.matrixWorld ?? root.matrixWorld).invert();
    if (resting) support(correction);
    toRoom.value.multiplyMatrices(correction, mesh.matrixWorld);
    basis.value.setFromMatrix4(toRoom.value);
  };
}

export function poseSwimmer(model: Model, root: Group, bottom?: number, move = boardGait(model)) {
  const pose = swimStroke(model),
    climb = clamber(model, root),
    clear = swimClearance(model, root, bottom);
  const scene = model.scene;
  const pelvis = joint(model, 'Pelvis'),
    start = pelvis.position.clone();
  const entry = [...model.byName.values()].flatMap((bone) =>
    bone instanceof Bone ? [{ bone, rotation: new Quaternion() }] : [],
  );
  const position = new Vector3();
  function capture() {
    start.copy(pelvis.position);
    for (const { bone, rotation } of entry) rotation.copy(bone.quaternion);
  }
  function blend(t: number) {
    for (const { bone, rotation } of entry) bone.quaternion.slerp(rotation, 1 - t);
    pelvis.position.lerp(start, 1 - t);
  }
  const twists = ['L', 'R'].map((side) => joint(model, 'Forearm' + side));
  let wasSwimming = false,
    facing: number | undefined,
    brace = 0,
    settle = 1;
  let tread: Swimmer['tread'];
  const soleHeight = (right: number, forward: number, reach: number) => {
    const a = sin(root.rotation.y),
      b = cos(root.rotation.y);
    return (
      tread!(
        root.position.x + right * b - forward * a,
        root.position.z - right * a - forward * b,
        reach,
      ) - root.position.y
    );
  };
  return (
    s: Swimmer,
    eye: Vector3,
    heading: number,
    dt: number,
    time: number,
    ready = 0,
    arms = ready,
  ) => {
    const { cycle } = s;
    const wet = s.place === 'swim' || s.place === 'climb';
    root.position.copy(eye);
    if (s.place !== 'swim') {
      pose.release();
      brace = 0;
      facing = undefined;
    }
    if (!wet) {
      if (wasSwimming) move.restore();
      wasSwimming = false;
      const drop = s.place === 'entry' ? Math.max(0, 1.562 - s.height) : 0;
      const release = smoothstep(drop, 0, 0.081);
      root.rotation.set(0, heading, 0, 'YXZ');
      root.position.y = s.height - 1.562;
      tread = s.tread;
      move.pose(
        s.pace * (1 - release),
        s.cycles,
        ready,
        time,
        tread ? soleHeight : undefined,
        s.stride,
        arms,
      );
      for (const bone of twists) bone.quaternion.identity();
      scene.position.set(0, 0, 0);
      settle = drop > 0 ? 0 : 1;
      if (drop > 0) {
        const tuck = smoothstep(drop, 0.145, 1.591);
        if (tuck > 0) {
          capture();
          pose(cycle, dt, time, 0, 0, 0, 1 - smoothstep(edge(eye.x, eye.z), 0.215, 0.71), 0);
          blend(tuck);
        }
        root.rotation.x = -0.208 * tuck;
        scene.position.y = -1.652;
        root.position.y += 1.652 + Math.min(drop, 0.084) * (1 - smoothstep(drop, 0.084, 0.26));
        clear(release);
      }
      return;
    }
    if (!wasSwimming) move.restore();
    wasSwimming = true;
    if (s.place === 'climb') return climb(s.exit);
    brace = Math.max(s.brace, brace - dt * 5);
    if (brace > 0) facing ??= heading;
    else if (facing !== undefined) {
      const delta = atan2(sin(heading - facing), cos(heading - facing));
      facing = Math.abs(delta) <= dt * 6.32 ? undefined : facing + Math.sign(delta) * dt * 6.32;
    }
    heading = facing ?? heading;
    const { x, z } = eye;
    const a = sin(heading),
      b = cos(heading);
    const deep = smoothstep(s.depth, 0.015, 0.65);
    const wall = smoothstep(edge(x, z), 0.215, 0.71);
    const room = smoothstep(edge(x + a * 1.42, z + b * 1.42), -0.36, 0.4);
    const approach = smoothstep(edge(x - a * 0.65, z - b * 0.65), -0.38, 0.42);
    settle = facing === undefined ? Math.min(1, settle + dt * 4.2) : Math.max(0, settle - dt * 8.6);
    const drive =
      smoothstep(settle, 0, 1) *
      Math.min(1, cycle.effort * 1.35) *
      smoothstep(s.pace, 0.05, 0.79) *
      Math.min(room, approach);
    const swim = lerp(drive, 1, deep);
    const floor = smoothstep(s.depth, 0.66, 1.138);
    const reach = smoothstep(edge(x - 0.54 * a, z - 0.54 * b), -0.177, 0.167);
    const tilt = lerp(0.208, 1.392 + 0.215 * deep, swim) + 0.03 * floor;
    root.rotation.set(-tilt, heading, 0, 'YXZ');
    scene.position.set(0, -1.652, 0);
    const breath = pose(cycle, dt, time, drive, deep, reach, 1 - wall, floor, s.pace);
    const up = lerp(0.099, 0.018 + 0.064 * breath, drive);
    root.position.y = lerp(
      water + up + 0.009 * sin(time * 2.1),
      eye.y + 0.083 + floor * 0.118,
      deep,
    );
    clear();
    if (brace > 0) {
      const t = smoothstep(brace, 0, 1);
      capture();
      position.copy(root.position);
      pose.release();
      climb(s.exit, t);
      blend(t);
      const delta = heading - s.exit.heading;
      const turn = atan2(sin(delta), cos(delta));
      const space = 0.09 + 0.16 * Math.abs(sin(turn));
      root.position.lerp(position, 1 - t).addScaledVector(s.exit.normal, -space * 4 * t * (1 - t));
      root.rotation.set(-tilt * (1 - t), heading - turn * brace, 0, 'YXZ');
      scene.position.y = lerp(-1.652, scene.position.y, t);
      clear('brace');
    }
    s.focus.set(0, -0.641, 0).applyQuaternion(root.quaternion).add(root.position);
  };
}

export function swimAvatar(
  ctx: VehicleContext,
  parent: Group,
  ripple: (x: number, z: number) => void,
) {
  const wake = swimWake(ctx, parent, ripple);
  const chairShade = loungeContact(ctx);
  const root = new Group();
  root.name = 'Aquatics · swimmer';
  parent.add(root);
  root.visible = false;
  let render: ReturnType<typeof poseSwimmer> | undefined,
    recline: ReturnType<typeof loungePose> | undefined,
    diver: ReturnType<typeof diveRig> | undefined,
    update: ReturnType<typeof shade> | undefined;
  let raised = 0;
  let lead = 0,
    heading = 0,
    last = -1,
    dry = 0;
  const previous = new Vector3();
  const selectSwimmer = bindWaterCrew(
    ctx,
    root,
    ctx.id === 'selene' ? 'platform' : 'swim',
    (model, wet, goggles) => {
      if (ctx.id === 'selene') diver = diveRig(model, wet, 'platform');
      render = poseSwimmer(model, root, shellDimensions(ctx).bottom + 0.012, diver?.deck);
      recline = loungePose(model, root);
      wake.attach(model);
      const light = shade(model, ctx);
      update = (group, fp, resting) => {
        lookAhead(model, last < 0 ? 0 : lead);
        wet.value = dry;
        if (goggles) goggles.scene.visible = !fp;
        light(group, fp, resting);
      };
    },
    () => {
      render = undefined;
      recline?.restore();
      recline = undefined;
      diver = undefined;
      update = undefined;
      root.visible = false;
      chairShade.clear();
      wake.attach();
    },
  );
  return {
    root,
    lounge(chair: Lounger, time: number, dt: number, third: boolean) {
      selectSwimmer();
      last = -1;
      dry = damp(dry, 0, 0.13, dt);
      wake.step(dt, false, true);
      root.visible = !!recline && third;
      if (!root.visible) return chairShade.clear();
      diver?.walk();
      recline?.(chair, time);
      update?.(root, false, true);
    },
    dive(pose: DivePose, position: Vector3, third: boolean) {
      recline?.restore();
      chairShade.clear();
      selectSwimmer();
      last = -1;
      wake.step(0, false, true);
      root.visible = !!diver && third;
      if (!diver) return;
      root.position.copy(position);
      root.position.y += water;
      root.rotation.set(pose.pitch, pose.twist ?? 0, pose.roll, 'ZXY');
      dry = pose.entry;
      diver.animate(pose);
      update?.(root, false);
    },
    hide() {
      recline?.restore();
      chairShade.clear();
      root.visible = false;
      last = -1;
      wake.step(0, false, true);
    },
    get ready() {
      return !!render;
    },
    draw(
      s: Swimmer,
      eye: Vector3,
      yaw: number,
      third: boolean,
      dt: number,
      time: number,
      cut: boolean,
      platform = false,
    ) {
      recline?.restore();
      chairShade.clear();
      selectSwimmer();
      const dx = eye.x - previous.x,
        dz = eye.z - previous.z;
      const wet = s.place === 'swim';
      const facing =
        s.place === 'climb'
          ? s.exit.heading
          : Math.hypot(dx, dz) > dt * 0.09
            ? atan2(-dx, -dz)
            : third
              ? heading
              : yaw;
      const delta = atan2(sin(facing - heading), cos(facing - heading));
      heading =
        s.bearing ??
        (last < 0 || cut || time < last ? yaw : heading + clamp(delta, -6.32 * dt, 6.32 * dt));
      const snap = last < 0 || cut || time < last;
      lead = snap ? 0 : turnGaze(lead, delta, dt);
      previous.copy(eye);
      last = time;
      dry = wet ? 1 : damp(dry, 0, 0.13, dt);
      root.visible =
        !!render &&
        (third || (cos(yaw - heading) > 0.51 && ((wet && s.pace > 0.22) || s.place === 'climb')));
      if (!root.visible || !render) {
        wake.step(dt, false, cut);
        return;
      }
      diver?.walk();
      const ready = platform ? boardApproach(eye.z, s.pace, heading) : 0;
      const orientation = heading - atan2(sin(heading), cos(heading)) * ready;
      raised = !platform || snap ? ready : raised + clamp(ready - raised, -3.2 * dt, 2.75 * dt);
      render(s, eye, orientation, dt, time, ready, raised);
      update?.(root, !third);
      wake.step(dt, wet && s.speed > 0.08, cut);
    },
  };
}
