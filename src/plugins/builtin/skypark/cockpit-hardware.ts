import { shipNames } from '@/plugins/sdk/orbital-names';
import * as THREE from 'three/webgpu';
import {
  color,
  fwidth,
  length,
  mx_noise_float,
  normalLocal,
  positionLocal,
  smoothstep,
} from 'three/tsl';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Point, ShipContext } from './spec';
import { cabinMetal } from './bridge-finish';
import { faceStock } from './bridge-contact';
import { matchContactChannels } from './bridge-handling';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';

type Frame = THREE.Object3D;
type Finish = THREE.Material;

export const identity = {
  'sky-gate': {
    title: shipNames['sky-gate'].code,
    band: '#dc5924',
    shell: '#c8d3da',
    panel: '#697883',
    trim: '#394750',
    liner: '#242d34',
    cloth: '#445664',
    metal: '#a7b6c3',
    lamp: 0xffefd6,
  },
  corona: {
    title: shipNames.corona.code,
    band: '#ce9441',
    shell: '#ded5bd',
    panel: '#9d9789',
    trim: '#4a4542',
    liner: '#34302e',
    cloth: '#77634d',
    metal: '#b6a382',
    lamp: 0xffdb9f,
  },
  nadir: {
    title: shipNames.nadir.code,
    band: '#b42426',
    shell: '#9fa8ad',
    panel: '#626369',
    trim: '#33383f',
    liner: '#262a2e',
    cloth: '#525456',
    metal: '#9b9fa6',
    lamp: 0xfff5ea,
  },
};

export function frame(parent: Frame, at: Point, pitch = 0, yaw = 0, roll = 0) {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(...at);
  g.rotation.set(pitch, yaw, roll);
  return g;
}

function attach(parent: Frame, finish: Finish, geometry: THREE.BufferGeometry, at: Point) {
  const item = new THREE.Mesh(geometry, finish);
  item.position.set(...at);
  parent.add(item);
  return item;
}

function stock(finish: Finish, size: Point, radius: number, segments: number) {
  if (finish instanceof THREE.MeshStandardMaterial && (finish.map || finish.emissiveMap))
    return new RoundedBoxGeometry(...size, segments, radius);
  const n = segments * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const [width, height, depth] = size;
  Object.assign(g.parameters, { width, height, depth, radius });
  const position = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  const half = new THREE.Vector3(...size).multiplyScalar(0.5).subScalar(radius);
  const dir = new THREE.Vector3();
  const corner = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i);
    corner.set(Math.sign(dir.x), Math.sign(dir.y), Math.sign(dir.z));
    dir.addScaledVector(corner, -0.5 / n).normalize();
    corner.multiply(half).addScaledVector(dir, radius);
    normal.setXYZ(i, dir.x, dir.y, dir.z);
    position.setXYZ(i, corner.x, corner.y, corner.z);
  }
  return g;
}

export function box(parent: Frame, finish: Finish, at: Point, size: Point, radius = 0) {
  const fillet = Math.min(radius, Math.min(...size) * 0.475);
  const geometry = radius
    ? stock(finish, size, fillet, radius >= 10 ? 2 : 1)
    : new THREE.BoxGeometry(...size);
  return attach(parent, finish, geometry, at);
}

export function rail(
  parent: Frame,
  finish: Finish,
  start: Point,
  end: Point,
  width: number,
  depth: number,
  r = 0,
) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const at = a.clone().lerp(b, 0.5);
  const part = box(parent, finish, at.toArray(), [width, a.distanceTo(b), depth], r);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return part;
}

export function disc(
  parent: Frame,
  finish: Finish,
  at: Point,
  radius: number,
  depth: number,
  segments = 18,
  endRadius = radius,
) {
  const g = new THREE.CylinderGeometry(endRadius, radius, depth, segments);
  g.rotateX(Math.PI / 2);
  return attach(parent, finish, g, at);
}

export function decal(
  parent: Frame,
  finish: THREE.MeshStandardMaterial,
  at: Point,
  w: number,
  h: number,
  rect: readonly [number, number, number, number],
) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv');
  const [x, y, width, height] = rect;
  const map = finish.emissiveMap ?? finish.map;
  if (!map) throw new Error('Missing flight deck atlas');
  const canvas = map.image as HTMLCanvasElement;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      (x + width * uv.getX(i)) / canvas.width,
      1 - (y + height * (1 - uv.getY(i))) / canvas.height,
    );
  }
  return attach(parent, finish, g, at);
}

function singleFinish(part: Frame): part is THREE.Mesh<THREE.BufferGeometry, Finish> {
  return part instanceof THREE.Mesh && !Array.isArray(part.material);
}

export function bake(parts: THREE.Group, ctx: ShipContext) {
  const batches = new Map<Finish, THREE.BufferGeometry[]>();
  parts.updateMatrixWorld(true);
  parts.traverse((mesh) => {
    if (!singleFinish(mesh)) return;
    const { geometry: src, material } = mesh;
    if (!src.index) {
      const count = src.getAttribute('position').count;
      src.setIndex(Array.from({ length: count }, (_, i) => i));
    }
    src.applyMatrix4(mesh.matrixWorld).scale(0.001, 0.001, 0.001);
    const batch = batches.get(material);
    if (batch) batch.push(src);
    else batches.set(material, [src]);
  });
  parts.clear();
  for (const [mat, batch] of batches) {
    matchContactChannels(mat, batch);
    const geom = ctx.bag.track(mergeGeometries(batch));
    if (!(mat instanceof THREE.MeshStandardMaterial && (mat.map || mat.emissiveMap))) {
      geom.deleteAttribute('uv');
    }
    for (const g of batch) g.dispose();
    const part = new THREE.Mesh(geom, mat);
    part.castShadow = !(mat instanceof THREE.MeshStandardMaterial && mat.emissiveMap);
    part.receiveShadow = true;
    parts.add(part);
  }
  return parts;
}

export function finishes(ctx: ShipContext) {
  const { id, bag } = ctx;
  const paint = identity[id];
  function upholstery() {
    const material = bag.track(
      new THREE.MeshPhysicalNodeMaterial({
        color: paint.cloth,
        roughness: 0.87,
        metalness: 0,
        sheen: 0.54,
        sheenColor: paint.shell,
        sheenRoughness: 0.64,
        envMapIntensity: 0.25,
      }),
    );
    const p = positionLocal;
    const weight = normalLocal.pow2().pow2().pow2();
    const fade = smoothstep(0.00054, 0.00175, length(fwidth(p))).oneMinus();
    const nap = mx_noise_float(p.mul(57)).mul(0.13);
    const drift = mx_noise_float(p.mul(143)).mul(0.84);
    const warp = p.mul(2520).add(drift).sin();
    const weft = p.mul(2210).sub(drift).sin();
    const thread = warp.yzx
      .mul(weft.zxy)
      .dot(weight)
      .div(weight.x.add(weight.y).add(weight.z))
      .mul(fade);
    material.colorNode = color(paint.cloth).mul(thread.mul(0.14).add(nap).add(1));
    material.roughnessNode = thread.mul(0.1).sub(nap.mul(0.39)).add(0.85);
    return material;
  }
  function polymer(tint: string, roughness: number, grainMm: number) {
    const material = bag.track(
      new THREE.MeshStandardNodeMaterial({
        color: tint,
        roughness,
        metalness: 0,
        envMapIntensity: 0.2,
      }),
    );
    const p = positionLocal.mul(1000 / grainMm);
    const fade = smoothstep(0.35, 1.15, length(fwidth(p))).oneMinus();
    const relief = mx_noise_float(p);
    const grain = relief.mul(fade);
    material.normalNode = proceduralBumpNormal(relief, fade.mul(grainMm * 0.000042));
    material.colorNode = color(tint).mul(grain.mul(0.067).add(1));
    material.roughnessNode = grain.mul(0.11).add(roughness);
    return material;
  }
  function coat(tint: string, roughness: number, metalness = 0.06, emission = 0) {
    return bag.track(
      new THREE.MeshStandardMaterial({
        color: tint,
        roughness,
        metalness,
        envMapIntensity: 0.32,
        emissive: tint,
        emissiveIntensity: emission,
      }),
    );
  }
  return {
    faceStock: faceStock(ctx),
    fabric: upholstery(),
    rubber: polymer('#1c2228', 0.74, 0.92),
    grip: polymer('#303135', 0.49, 2.66),
    liner: polymer(paint.liner, 0.81, 2.85),
    carbon: polymer(paint.trim, 0.57, 1.65),
    fascia: coat(paint.panel, 0.6, 0.08),
    edge: coat(paint.shell, 0.48, 0.16),
    accent: coat(paint.band, 0.46, 0.08),
    satin: cabinMetal(ctx, paint.metal),
    hatchGlass: bag.track(
      new THREE.MeshPhysicalNodeMaterial({
        name: 'Bridge · tinted safety glass',
        color: 0x122430,
        metalness: 0.08,
        roughness: 0.19,
        clearcoat: 0.74,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.19,
      }),
    ),
    ivory: coat('#e2dfd1', 0.42, 0.18),
    amber: coat('#ffaf52', 0.36, 0.04, 1.36),
    lamp: coat('#ffdb9f', 0.38, 0.05, 1.54),
    green: coat('#69e8ae', 0.44, 0.04, 0.88),
    red: coat('#ad3129', 0.39),
  };
}

export type Finishes = ReturnType<typeof finishes>;

export function screw(p: Frame, m: Finishes, x: number, y: number, z: number) {
  disc(p, m.rubber, [x, y, z], 4.1, 1.4, 10);
  disc(p, m.satin, [x, y, z + 0.8], 3.4, 1.4, 10, 3);
  box(p, m.rubber, [x, y, z + 1.6], [4.8, 1.2, 0.45]).rotation.z = (x + y) * 0.73;
}

export function knob(
  parent: Frame,
  m: Finishes,
  at: Point,
  radius: number,
  angle: number,
  light = false,
) {
  const p = frame(parent, at, 0, 0, angle);
  const skirt = light ? m.edge : m.carbon;
  disc(p, m.rubber, [0, 0, 1], radius + 4, 3);
  disc(p, m.satin, [0, 0, 4], radius + 2, 4, 24, radius);
  const geometry = new THREE.CylinderGeometry(radius - 1, radius, 18, 40);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const a = Math.atan2(positions.getX(i), positions.getZ(i));
    if (Math.cos(a * 20) < 0) {
      positions.setX(i, positions.getX(i) * 0.89);
      positions.setZ(i, positions.getZ(i) * 0.89);
    }
  }
  geometry.computeVertexNormals();
  attach(p, skirt, geometry.rotateX(Math.PI / 2), [0, 0, 15]);
  disc(p, m.satin, [0, 0, 24], radius - 1, 3, 24, radius - 2.5);
  disc(p, skirt, [0, 0, 26], radius - 4, 2, 24, radius - 4.8);
  box(p, light ? m.rubber : m.ivory, [0, radius * 0.52, 27.2], [3.4, radius * 0.58, 1]);
}
