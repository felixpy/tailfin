import * as T from 'three/webgpu';
import { float, normalLocal, positionLocal, uniform, vec2, vec3 } from 'three/tsl';
import type { Point, Tower } from './tower-parts';

const x = -1.01534;
const y = 14.37881;
const roll = 0.01833;
const spots = [3.44, 7.18] as const;

export function boardIllumination(p: T.Node<'vec3'>, n: T.Node<'vec3'>) {
  const light = (source: T.Node<'vec3'>, watts: number) => {
    const d = source.sub(p);
    const d2 = d.dot(d).max(0.08);
    const cosine = n.dot(d).max(0).div(d2.sqrt());
    const cone = d.y.max(0).pow2().div(d2);
    return cosine.mul(cone).mul(watts).div(d2.add(1.46));
  };
  const front = light(vec3(x, y, spots[0]), 6.9);
  const rear = light(vec3(x, y, spots[1]), 6.9);
  const cove = light(vec3(p.x.clamp(-1.201, 1.201), 12.847, 8.194), 4.74);
  const aperture = p.y.smoothstep(7.38, 9.79).mul(p.z.smoothstep(-3.07, 2.94));
  const deck = aperture.mul(p.x.abs().smoothstep(1.48, 4.59).oneMinus());
  return vec3(1, 0.838, 0.704)
    .mul(front.add(rear))
    .add(vec3(0.798, 0.909, 1).mul(cove))
    .mul(deck);
}

export function downlights(p: Tower) {
  for (const z of spots) {
    const at = (d: number): Point => [x + d * Math.sin(roll), y - d * Math.cos(roll), z];
    p.rod(['alloy', 0x3d3b34], at(-0.003), at(0.006), 0.083, 32);
    p.rod(['alloy', 0xab9675], at(0.005), at(0.011), 0.079, 32);
    p.rod(['alloy', 0x201e19], at(0.01), at(0.013), 0.068, 32);
    p.rod(['lens', 0xffe8cd], at(0.012), at(0.014), 0.056, 32);
  }
}

function boardPoint(diver: T.Object3D, level: number, name: string, offset: Point = [0, 0, 0]) {
  const inverse = new T.Matrix4();
  const p = new T.Vector3();
  let model: T.Object3D | undefined;
  let bone: T.Object3D | undefined;
  return uniform(p).onRenderUpdate(() => {
    if (model !== diver.children[0]) {
      model = diver.children[0];
      bone = diver.getObjectByName(name);
    }
    if (!diver.visible || !diver.parent || !bone || diver.position.y < level - 0.14) {
      return p.set(30, level + 1, 30);
    }
    return p
      .set(...offset)
      .applyMatrix4(bone.matrixWorld)
      .applyMatrix4(inverse.copy(diver.parent.matrixWorld).invert());
  });
}

function diverShade(diver: T.Object3D | undefined, level: number) {
  if (!diver) return () => float(1);
  const actor = diver;
  const points = new Map<string, T.Node<'vec3'>>();
  return (z: number) => {
    const source = vec2(x, z);
    const projected = new Map<string, T.Node<'vec3'>>();
    function project(name: string) {
      let image = projected.get(name);
      if (!image) {
        const p = points.get(name) ?? boardPoint(actor, level, name);
        points.set(name, p);
        const scale = float(y - level).div(float(y).sub(p.y).max(1));
        image = vec3(p.xz.sub(source).mul(scale).add(source), scale);
        projected.set(name, image);
      }
      return image;
    }
    let blocked: T.Node<'float'> = float(0);
    function cast(start: string, end: string, r0: number, r1: number) {
      const a = project(start),
        b = project(end);
      const stride = b.sub(a);
      const delta = positionLocal.xz.sub(a.xy);
      const t = delta.dot(stride.xy).div(stride.xy.dot(stride.xy).max(0.00001)).clamp();
      const scale = stride.z.mul(t).add(a.z);
      const r = t
        .mul(r1 - r0)
        .add(r0)
        .mul(scale);
      const distance = delta.sub(stride.xy.mul(t)).length().sub(r);
      const width = scale.sub(1).max(0).mul(0.112).add(0.021);
      blocked = blocked.max(distance.smoothstep(width.negate(), width).oneMinus());
    }
    cast('Pelvis', 'Nape', 0.145, 0.162);
    cast('Nape', 'Helmet', 0.071, 0.119);
    cast('ArmL', 'ArmR', 0.093, 0.093);
    for (const side of ['L', 'R']) {
      cast('Ankle' + side, 'Knee' + side, 0.04, 0.071);
      cast('Knee' + side, 'Hip' + side, 0.071, 0.104);
      cast('Arm' + side, 'Elbow' + side, 0.062, 0.048);
      cast('Elbow' + side, 'Wrist' + side, 0.049, 0.032);
    }
    return blocked.mul(normalLocal.y.clamp()).mul(0.87).oneMinus();
  };
}

export function workLight(diver?: T.Object3D, level = 0) {
  const cone = (z: number) => {
    const ray = vec3(x, y, z).sub(positionLocal);
    const d2 = ray.dot(ray).max(0.1);
    const incident = normalLocal.dot(ray).max(0).div(d2.sqrt());
    const field = ray.y.max(0).pow2().div(d2);
    return incident.mul(field.pow2()).div(d2.add(0.3)).mul(6.9);
  };
  const visibility = diverShade(diver, level);
  const direct = (z: number) => cone(z).mul(visibility(z));
  return vec3(1, 0.838, 0.704).mul(direct(spots[0]).add(direct(spots[1])));
}

export function footContact(diver: T.Object3D | undefined, level: number) {
  if (!diver) return float(1);
  const side = (sign: number) => {
    const name = sign < 0 ? 'AnkleL' : 'AnkleR';
    const pad = (across: number, along: number, depth: number, rx: number, rz: number) => {
      const centre = boardPoint(diver, level, name, [sign * across, along, -depth]);
      const h = centre.y.sub(level).max(0);
      const shadow = positionLocal.xz.sub(centre.xz).sub(vec2(0.22, 0.13).mul(h));
      const r = shadow.div(vec2(rx, rz).add(h.mul(0.44)));
      const distance = r.dot(r);
      const falloff = distance.mul(-1.17).exp().mul(0.56).add(distance.mul(-0.21).exp().mul(0.105));
      return falloff.mul(h.smoothstep(0, 0.112).oneMinus());
    };
    const heel = pad(-0.014, -0.013, 0.06, 0.034, 0.038);
    const arch = pad(0.012, 0.048, 0.063, 0.024, 0.051).mul(0.53);
    const ball = pad(0.006, 0.115, 0.068, 0.052, 0.048);
    const toes = pad(0.005, 0.18, 0.065, 0.04, 0.026);
    return heel.max(arch).max(ball).max(toes);
  };
  return side(-1).max(side(1)).mul(normalLocal.y.clamp()).oneMinus().toVar();
}
