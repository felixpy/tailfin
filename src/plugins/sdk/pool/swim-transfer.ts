import {
  MathUtils,
  Matrix4,
  Vector3,
  type Group,
  type MeshBasicNodeMaterial,
  type MeshStandardNodeMaterial,
  type Node,
  type Object3D,
} from 'three/webgpu';
import { Fn, If, float, mix, normalLocal, positionLocal, uniform, vec2, vec3 } from 'three/tsl';
import { pendants, readingLamps } from './club-lanterns';
import { clubFloor } from './gallery-plan';

type V = Node<'vec3'>;
type F = Node<'float'>;
const panel = { y: 2.953, z: 11.55, halfX: 1.082, halfZ: 0.556 };

type Receiver = {
  ship: string;
  p: V;
  n: V;
  ray: V;
  albedo: V;
  film: V;
  rough: F;
  rim: F;
  day: F;
};

function galleryLight({ p, n, ray, albedo, film, rough, rim }: Receiver) {
  const first = readingLamps[0]!;
  const pitch = readingLamps[1]!.z - first.z;
  const row = p.z
    .sub(first.z)
    .div(pitch)
    .floor()
    .clamp(0, readingLamps.length - 2);
  const z = row.mul(pitch).add(first.z).sub(p.z);
  const dy = p.y.sub(first.y);
  const dx = float(first.x).sub(p.x);
  const y = dy.clamp(-first.half, first.half).sub(dy);
  const velvet = rough.smoothstep(0.34, 0.63).mul(rim).mul(0.042);
  const gloss = film.dot(vec3(0.053, 0.039, 0.16)).add(0.031);
  function shade(dz: F) {
    const delta = vec3(dx, y, dz);
    const d2 = delta.dot(delta).max(0.001);
    const direction = delta.div(d2.sqrt());
    const facing = n.dot(direction).mul(0.72).add(0.28).clamp();
    const wash = facing.mul(0.661).add(0.163).div(d2.add(0.58));
    const blur = rough.pow2().mul(0.91).add(0.081);
    const beam = ray.dot(direction).oneMinus().max(0).div(blur.pow2()).add(1);
    const spec = gloss.div(beam.pow2()).add(velvet.mul(facing)).div(d2.mul(0.719).add(0.66));
    return albedo
      .mul(wash)
      .add(spec)
      .mul(d2.smoothstep(4.8, pitch * pitch).oneMinus());
  }
  const warm = vec3(1, 0.722, 0.477);
  const coverage = p.y
    .smoothstep(clubFloor - 0.07, clubFloor + 0.28)
    .mul(dx.smoothstep(-0.157, 0.125))
    .mul(dx.smoothstep(2.22, 2.78).oneMinus());
  return shade(z)
    .add(shade(z.add(pitch)))
    .mul(warm)
    .mul(coverage);
}

function cabinLight({ ship, p, n, ray, albedo, film, rough, rim, day }: Receiver, door: F) {
  const warm = vec3(1, 0.841, 0.665);
  const lining =
    ship === 'sky-gate'
      ? vec3(0.265, 0.275, 0.286)
      : ship === 'nadir'
        ? vec3(0.312, 0.327, 0.302)
        : vec3(0.374, 0.357, 0.322);
  const lower = vec3(0.197, 0.141, 0.105);
  const wall = mix(lower, lining, p.y.smoothstep(0.36, 1.31));
  const doorLight = p.z
    .smoothstep(9.83, 13.28)
    .oneMinus()
    .mul(n.z.negate().mul(0.54).add(0.46).clamp());
  const floor = p.y.smoothstep(0.015, 0.37).mul(0.42).add(0.58);
  const bounce = wall
    .mul(n.x.abs().mul(0.38).add(n.y.mul(0.22)).add(0.81))
    .mul(floor)
    .add(vec3(0.198, 0.257, 0.319).mul(doorLight.mul(door).mul(day)));

  function lamp(target: V, radius: number) {
    const d = target.sub(p);
    const d2 = d.dot(d).add(radius * radius);
    const facing = n.dot(d);
    const cosine = facing
      .pow2()
      .add(radius * radius)
      .sqrt()
      .add(facing)
      .mul(0.5)
      .div(d2.sqrt());
    return cosine.div(d2);
  }
  const central = lamp(vec3(0, panel.y, panel.z), 0.814).mul(4.28);
  const z = p.z.clamp(10.372, 13.065);
  const strips = lamp(vec3(1.364, 2.911, z), 0.613)
    .add(lamp(vec3(-1.364, 2.911, z), 0.613))
    .mul(0.53);
  const rear = lamp(vec3(p.x.mul(0.52), 2.496, 12.966), 0.436).mul(0.48);
  const front = lamp(vec3(p.x.mul(0.52), 2.744, 9.804), 0.51).mul(0.92);
  const diffuse = bounce.add(warm.mul(central.add(strips).add(rear).add(front)));

  const travel = p.y.negate().add(panel.y).div(ray.y.max(0.09));
  const extent = p.xz.add(ray.xz.mul(travel)).sub(vec2(0, panel.z)).abs();
  const width = rough.pow2().mul(travel).mul(0.83).add(0.082);
  const edge = extent.sub(vec2(panel.halfX, panel.halfZ)).div(width);
  const footprint = edge.x
    .max(edge.y)
    .smoothstep(-0.78, 1)
    .oneMinus()
    .mul(ray.y.smoothstep(0.11, 0.49))
    .div(width.pow2().mul(1.45).add(1));
  const gloss = film
    .dot(vec3(0.056, 0.043, 0.145))
    .add(rim.mul(0.031))
    .add(0.035);
  const fibres = rough.smoothstep(0.391, 0.721).mul(rim).mul(0.031);
  const sheen = warm.mul(footprint.add(strips.mul(0.194)).mul(gloss).add(fibres.mul(central)));
  const ambience = mix(vec3(0.729, 0.681, 0.622), vec3(1), day);
  return diffuse.mul(albedo).add(sheen).mul(ambience);
}

export function transferReceiver(receiver: Receiver) {
  const { p } = receiver;
  const door = uniform(-1);
  const loft = uniform(0);
  let panelDoor: Object3D | undefined;
  const passage = p.x
    .abs()
    .smoothstep(0.976, 1.528)
    .oneMinus()
    .mul(p.y.smoothstep(2.42, 2.76).oneMinus());
  const zone = p.z.smoothstep(9.531, 10.656).mul(passage).mul(door.smoothstep(-1, 0));
  const light = Fn(() => {
    const source = vec3(0).toVar();
    If(door.greaterThanEqual(0), () => {
      const spill = p.z.smoothstep(8.29, 10.42).mul(door).mul(passage);
      source.assign(cabinLight(receiver, door).mul(zone.max(spill)));
    });
    If(loft.greaterThan(0), () => {
      source.assign(galleryLight(receiver));
    });
    return source;
  })();
  return {
    light,
    poolWeight: zone.oneMinus(),
    update(root: Group) {
      door.value = -1;
      const { x, y, z } = root.position;
      loft.value = x > 3.54 && x < 8.35 && y > 0.72 ? 1 : 0;
      if (z < 7.41 || y > 2.71 || Math.abs(x) > 2.42) return;
      panelDoor ??= root.parent?.getObjectByName('Pool · sliding panel 1')?.parent ?? undefined;
      if (panelDoor) door.value = Math.min(1, panelDoor.position.x / 1.084);
    },
  };
}

function gallerySource(light: Vector3, p: Vector3) {
  light.set(0, 0, 0);
  let sum = 0;
  for (const row of [pendants, readingLamps]) {
    for (const lamp of row) {
      const r2 = (lamp.x - p.x) ** 2 + (lamp.z - p.z) ** 2;
      if (r2 > 25) continue;
      const w = (1 - r2 / 25) ** 2 / (0.87 + r2);
      light.x += lamp.x * w;
      light.y += lamp.y * w;
      light.z += lamp.z * w;
      sum += w;
    }
  }
  if (sum) light.divideScalar(sum);
  else light.set(p.x, p.y + 2.1, p.z);
}

function occupant(root: Group, loft: boolean) {
  const inverse = new Matrix4();
  const light = uniform(new Vector3(0, panel.y, panel.z));
  let model: Object3D | undefined, actor: Object3D | undefined;
  const anchors: {
    name: string;
    p: Vector3;
    forward: number;
    down: number;
    bone?: Object3D | undefined;
  }[] = [];
  const active = uniform(0).onRenderUpdate(() => {
    const world = loft ? root.parent : root;
    if (!world) return 0;
    if (actor?.parent !== world) actor = world.getObjectByName('Aquatics · swimmer');
    if (!actor?.visible) return 0;
    const p = actor.position;
    const weight = loft
      ? 1 - MathUtils.smoothstep(Math.abs(p.y - clubFloor), 0.065, 0.234)
      : Math.abs(p.y) < 0.34
        ? MathUtils.smoothstep(p.z, 9.12, 9.69)
        : 0;
    if (weight === 0) return 0;
    if (loft) gallerySource(light.value, p);
    const changed = model !== actor.children[0];
    model = actor.children[0];
    inverse.copy(world.matrixWorld).invert();
    for (const anchor of anchors) {
      if (changed || !anchor.bone) anchor.bone = model?.getObjectByName(anchor.name);
      if (!anchor.bone) anchor.p.set(0, 0, -6);
      else
        anchor.p
          .set(0, anchor.forward, -anchor.down)
          .applyMatrix4(anchor.bone.matrixWorld)
          .applyMatrix4(inverse);
    }
    return weight;
  });
  function point(name: string, forward = 0, down = 0) {
    const p = new Vector3();
    anchors.push({ name, p, forward, down });
    return uniform(p);
  }
  const legs = ['L', 'R'].map((side) => {
    const name = 'Ankle' + side;
    return {
      heel: point(name, -0.016, 0.059),
      ball: point(name, 0.12, 0.068),
      toe: point(name, 0.187, 0.065),
      ankle: point(name),
      knee: point('Knee' + side),
      hip: point('Hip' + side),
    };
  });
  return { active, legs, light, pelvis: point('Pelvis'), nape: point('Nape') };
}

function floorVisibility(root: Group, lift?: { centre: number; shift: number }) {
  const { active, legs, light, pelvis, nape } = occupant(root, !lift);
  const level = lift ? 0.004 : clubFloor;
  const floor = lift ? positionLocal.xz.sub(vec2(lift.centre, lift.shift)) : positionLocal.xz;
  const area = lift ? vec2(panel.halfX, panel.halfZ) : vec2(0.558, 0.629);
  return Fn(() => {
    const shade = float(0).toVar();
    If(
      active
        .greaterThan(0)
        .and(
          positionLocal.y
            .sub(level)
            .abs()
            .lessThan(lift ? 0.024 : 0.007),
        )
        .and(floor.sub(pelvis.xz).length().lessThan(2.6))
        .and(normalLocal.y.greaterThan(0.38)),
      () => {
        function project(p: V) {
          const h = p.y.sub(level).max(0);
          const t = h.div(light.y.sub(p.y).max(0.75));
          return { at: p.xz.add(p.xz.sub(light.xz).mul(t)), t };
        }
        function cast(a: V, b: V, r: number, opacity: number) {
          const q = project(a),
            s = project(b);
          const axis = s.at.sub(q.at),
            delta = floor.sub(q.at);
          const u = delta.dot(axis).div(axis.dot(axis).max(0.00001)).clamp();
          const spread = q.t.add(s.t.sub(q.t).mul(u));
          const width = area.mul(spread.mul(0.72)).add(r);
          const d = delta.sub(axis.mul(u)).div(width);
          const core = d.dot(d).mul(-0.96).exp();
          shade.assign(shade.max(core.mul(r * opacity).div(width.x)));
        }
        for (const { heel, ball, toe, ankle, knee, hip } of legs) {
          cast(heel, ball, 0.052, 0.78);
          cast(ball, toe, 0.056, 0.84);
          cast(ankle, knee, 0.076, 0.55);
          cast(knee, hip, 0.092, 0.63);
        }
        if (lift) cast(pelvis, nape, 0.174, 0.8);
      },
    );
    return shade
      .mul(active)
      .mul(lift ? 1 : 0.854)
      .oneMinus();
  })();
}

export function galleryShadow(root: Group, material: MeshStandardNodeMaterial) {
  const visibility = floorVisibility(root);
  material.colorNode = (material.colorNode as V).mul(visibility);
  material.emissiveNode = (material.emissiveNode as V).mul(visibility);
}

export function transferShadow(
  world: Group,
  material: MeshBasicNodeMaterial,
  centre: number,
  shift: number,
) {
  material.colorNode = (material.colorNode as V).mul(floorVisibility(world, { centre, shift }));
}
