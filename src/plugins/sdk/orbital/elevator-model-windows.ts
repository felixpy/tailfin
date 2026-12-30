import * as T from 'three/webgpu';
import {
  Fn,
  If,
  float,
  modelViewMatrix,
  modelWorldMatrix,
  positionLocal,
  positionView,
  positionViewDirection,
  positionWorld,
  select,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '@/plugins/sdk';
import { pressureGlass } from '../pressure-glass';
import { Parts, type Paint, dark, gun, rubber, shadow, zinc } from './room-parts';
import { nickel, rounded, web } from './capsule-model-skin';
import {
  bronze,
  champagne,
  observationPort,
  pearl,
  satin,
  silk,
  umber,
} from './elevator-model-trim';
import { cabinRadiance, type WindowLight } from './elevator-model-reflection';

const { z, y, pane, stroke, radius } = observationPort;
const halfWidth = observationPort.halfWidth + 0.018;
const halfHeight = observationPort.halfHeight + 0.028;
const shutterHeight = 2 * halfHeight + 0.04;

export function windowHull(p: Parts, side: number, arrival: boolean) {
  const block = (bottom: number, top: number, back: number, front: number) =>
    p.box(
      dark,
      [side * 2.233, (top + bottom) / 2, (back + front) / 2],
      [0.066, top - bottom, front - back],
    );
  if (arrival) return block(-0.051, 2.883, -2.279, 2.431);
  const foot = y - halfHeight,
    head = y + halfHeight;
  block(-0.051, foot, -2.279, 2.431);
  block(head, 2.883, -2.279, 2.431);
  block(foot, head, -2.279, z - halfWidth);
  block(foot, head, z + halfWidth, 2.431);
}

export function windowLining(p: Parts) {
  p.box(shadow, [0, 0.026, -0.022], [3.081, 0.082, 0.026]);
  p.box(gun, [0, 0.026, -0.055], [3.077, 0.064, 0.054]);
  p.box(bronze, [0, 0.028, -0.002], [3.062, 0.073, 0.046], 0.004);
  p.box(champagne, [0, 0.064, 0.012], [3.059, 0.009, 0.015], 0.002);
  p.box(shadow, [0, 2.567, -0.022], [3.081, 0.534, 0.026]);
  p.box(pearl, [0, 2.466, -0.016], [3.056, 0.322, 0.032], 0.007);
  const arc = (w: number, bottom: number, top: number, r: number, d: number) =>
    rounded(w, (top - bottom) / 2, r, (u, v) => [u, (top + bottom) / 2 + v, d], 6);
  let last = arc(1.535, 0.058, 2.301, 0.001, -0.007);
  const lip = (paint: Paint, w: number, bottom: number, top: number, r: number, d: number) => {
    const next = arc(w, bottom, top, r, d);
    p.add(paint, web(last, next));
    last = next;
  };
  lip(pearl, 1.386, 0.067, 2.294, 0.225, 0);
  lip(umber, 1.375, 0.072, 2.284, 0.218, 0);
  lip(champagne, 1.364, 0.08, 2.27, 0.211, 0.012);
  lip(silk, 1.306, 0.093, 2.234, 0.183, 0.016);
  lip(nickel, 1.287, 0.099, 2.224, 0.17, 0.012);
  lip(gun, 1.254, 0.108, 2.197, 0.16, -0.013);
  lip(rubber, 1.245, 0.115, 2.191, 0.155, -0.031);
  last = arc(1.272, 0.084, 2.22, 0.001, -0.073);
  lip(shadow, 1.253, 0.106, 2.198, 0.16, -0.073);
  lip(zinc, 1.247, 0.115, 2.189, 0.156, -0.081);
  lip(
    rubber,
    observationPort.halfWidth,
    y - observationPort.halfHeight,
    y + observationPort.halfHeight,
    radius,
    2.126 - pane,
  );
  for (const side of [-1, 1]) {
    for (const v of [-0.812, -0.565, 0.279, 0.545, 0.812]) {
      const u = side * 1.337;
      p.rod(umber, [u, y + v, 0.012], [u, y + v, 0.016], 0.012, 16);
      p.rod(nickel, [u, y + v, 0.016], [u, y + v, 0.018], 0.008, 6);
    }
  }
}

export function windowGlass(ctx: VehicleContext, windows: WindowLight) {
  const panes = [-1, 1].map((side) =>
    new T.PlaneGeometry(2 * halfWidth + 0.02, 2 * halfHeight + 0.02)
      .rotateY((-side * Math.PI) / 2)
      .translate(side * pane, y, z),
  );
  const geometry = ctx.bag.track(mergeGeometries(panes));
  for (const plane of panes) plane.dispose();
  const edge = vec2(positionLocal.z.sub(z), positionLocal.y.sub(y))
    .abs()
    .sub(vec2(observationPort.halfWidth - radius, observationPort.halfHeight - radius));
  const mat = pressureGlass(ctx, {
    name: 'Selene · observation glass',
    edge: float(radius).sub(edge.max(0).length()),
    reflection: (ray, p, blur) =>
      cabinRadiance(p, ray, blur.add(0.16), float(0), windows).mul(0.32),
    lights: [-1, 1].flatMap((s) => [
      {
        center: [s * 1.674, 2.752, -0.228],
        u: [0.056, 0, 0],
        v: [0, 0, 1.464],
        color: [0.206, 0.142, 0.075],
      },
      {
        center: [s * 0.808, 1.16, 1.604],
        u: [0.006, 0, 0],
        v: [0, 0.832, 0],
        color: [0.164, 0.131, 0.096],
      },
    ]),
    thickness: 0.044,
  });
  const chase = uniform(0);
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const outer = eye.x.mul(positionLocal.x).greaterThan(0);
  const grazing = eye.x.abs().clamp().oneMinus().pow(5);
  const reflected = Fn(() => {
    const result = vec3(0).toVar();
    If(chase.greaterThan(0), () => {
      const localRay = vec4(eye.x, eye.y.negate(), eye.z.negate(), 0);
      const ray = modelWorldMatrix.mul(localRay).xyz.normalize();
      const sky = ctx.reflectSky?.(positionWorld, ray, 'orbit') ?? vec3(0.08, 0.133, 0.21);
      result.assign(
        sky
          .clamp(0, 2.6)
          .mul(grazing.mul(0.65).add(0.41))
          .add(vec3(0.006, 0.013, 0.021)),
      );
    });
    return result;
  })();
  const innerRadiance = mat.colorNode as T.Node<'vec3'>;
  mat.colorNode = select(outer, reflected, innerRadiance);
  const distance = positionView.length().mul(eye.x.abs());
  const exterior = grazing.mul(0.51).add(0.422).mul(distance.smoothstep(0.35, 4.84));
  mat.opacityNode = select(outer, exterior, mat.opacityNode);
  mat.fog = false;
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = mat.name;
  return { mesh, chase };
}

export function windowShutters(mount: (p: Parts, name: string) => T.Group) {
  const tracks: { part: T.Group; run: number }[] = [];
  for (const end of [-1, 1]) {
    const lead = new Parts(),
      follower = new Parts();
    for (const side of [-1, 1]) {
      const x = side * 2.167;
      const at = (u: number) => z + end * u;
      lead.box(pearl, [x, y, at(0.329)], [0.012, shutterHeight, 0.658], 0.003);
      lead.box(umber, [x, y, at(0.006)], [0.016, shutterHeight + 0.002, 0.012]);
      lead.box(
        champagne,
        [side * 2.161, y, at(0.021)],
        [0.004, shutterHeight + 0.002, 0.018],
        0.001,
      );
      lead.box(satin, [side * 2.161, y, at(0.643)], [0.004, shutterHeight + 0.002, 0.025], 0.001);
      follower.box(silk, [side * 2.188, y, at(0.946)], [0.012, shutterHeight, 0.662], 0.002);
      follower.box(
        bronze,
        [side * 2.18, y, at(0.625)],
        [0.007, shutterHeight + 0.002, 0.02],
        0.002,
      );
    }
    tracks.push(
      { part: mount(lead, 'window shutter'), run: end * stroke },
      { part: mount(follower, 'window shutter'), run: end * 0.657 },
    );
  }
  return (closure: number) => {
    for (const { part, run } of tracks) {
      part.position.z = run * (1 - closure);
      part.visible = closure > 0;
    }
  };
}
