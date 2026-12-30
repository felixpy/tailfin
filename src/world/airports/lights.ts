import type { DisposableBag } from '@engine/core/disposable';
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraWorldMatrix,
  dot,
  exp,
  float,
  Fn,
  If,
  length,
  max,
  mix,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  positionGeometry,
  positionWorld,
  screenSize,
  smoothstep,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { CityLighting } from '../city/city-material';
import type { RunwaySite } from './strip';

const lamps = {
  white: [1, 0.82, 0.56],
  amber: [1, 0.47, 0.025],
  red: [1, 0.023, 0.006],
  green: [0.015, 1, 0.36],
  blue: [0.022, 0.16, 1],
  dark: [0, 0, 0],
} as const;
type Light = keyof typeof lamps;

export interface Beacon {
  readonly x: number;
  readonly at: number;
  readonly raised: boolean;
  readonly forward: Light;
  readonly backward: Light;
}

export function beacons(site: RunwaySite) {
  const all: Beacon[] = [];
  const strip = site.length;
  const t = site.thresholdOffset;
  const add = (x: number, at: number, forward: Light, backward: Light, raised = false) => {
    all.push({ x, at, forward, backward, raised });
  };
  for (let at = 0; at <= strip; at += 60) {
    for (const sign of [-1, 1]) {
      const inTurnout =
        sign === 1 &&
        (at === 600 || (at > 2375 && at < 2495) || (at > 2680 && at < 2793) || at > 3195);
      add(
        sign * (site.width / 2 + 0.8),
        at,
        at < t ? 'red' : at >= strip - 600 ? 'amber' : 'white',
        at <= 600 ? 'amber' : 'white',
        !inTurnout,
      );
    }
  }
  const centre = (remaining: number): Light =>
    remaining < 300 ? 'red' : remaining <= 900 && remaining % 30 === 0 ? 'red' : 'white';
  for (let at = t + 15; at < strip; at += 15) add(0, at, centre(strip - at), centre(at - t));
  for (let x = -27; x <= 27; x += 3) {
    add(x, t, 'green', 'red');
    add(x, strip - 1, 'red', 'green');
  }
  for (let at = t + 30; at <= t + 900; at += 30) {
    for (const sign of [-1, 1])
      for (const x of [9.2, 10.7, 12.2]) add(x * sign, at, 'white', 'dark');
  }
  for (let at = t - 30; at >= 0; at -= 30) {
    for (const x of [-2, -1, 0, 1, 2]) add(x, at, 'white', 'dark');
    for (const sign of [-1, 1]) for (const x of [9.2, 10.7, 12.2]) add(x * sign, at, 'red', 'dark');
  }
  for (let distance = 180; distance <= 900; distance += 30) {
    const at = t - distance;
    const centreline =
      distance <= 300 ? [-2, -1, 0, 1, 2] : distance <= 600 ? [-0.85, 0.85] : [-1.6, 0, 1.6];
    for (const x of centreline) add(x, at, 'white', 'dark', true);
    for (const sign of [-1, 1]) {
      if (distance <= 270)
        for (const x of [9.2, 10.7, 12.2]) add(sign * x, at, 'red', 'dark', true);
      if (distance % 150 === 0) {
        const count = distance / 150 + 4;
        for (let i = 1; i <= count; i++) add(sign * i * 2.5, at, 'white', 'dark', true);
      }
    }
  }
  for (const [x, at] of [
    [46, 585],
    [46, 610],
    [46, 2444],
    [43, 2495],
    [45, 2744],
    [42, 2794],
    [44, 3214],
    [48, 3268],
  ] as const) {
    add(x, at, 'blue', 'blue');
  }
  return all;
}

function beaconGeometry(units: readonly Beacon[]) {
  const positions: number[] = [],
    forward: number[] = [],
    backward: number[] = [],
    offset: number[] = [],
    indices: number[] = [];
  for (const { x, at, raised, forward: f, backward: b } of units) {
    const i = positions.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(x, at < 0 ? 1.075 : raised ? 0.355 : 0.029, -at);
      forward.push(...lamps[f]);
      backward.push(...lamps[b]);
      offset.push(u, v);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aForward', new THREE.Float32BufferAttribute(forward, 3));
  geo.setAttribute('aBackward', new THREE.Float32BufferAttribute(backward, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(offset, 2));
  geo.setIndex(indices);
  return geo;
}

function mountingHeight(anchor: THREE.Node<'vec2'>, lighting: CityLighting, site: RunwaySite) {
  const base = modelWorldMatrix.mul(vec4(anchor.x, 0, anchor.y, 1)).xz.toConst();
  const offset = base.sub(cameraPosition.xz);
  const sag = dot(offset, offset).div(2 * 6_371_000);
  const ground = float(0).toVar();
  If(anchor.y.greaterThan(0), () => {
    ground.assign(lighting.samplers.sampleTerrainDemTSL(base).x.sub(site.elevation));
  });
  return vec3(0, ground.sub(sag), 0);
}

function hardware(
  units: readonly Beacon[],
  bag: DisposableBag,
  lighting: CityLighting,
  site: RunwaySite,
) {
  const u = lighting.uniforms;
  const anchors: number[] = [];
  const positions: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const profile = [
    [0.22, 0, 0.11],
    [0.185, 0.045, 0.22],
    [0.064, 0.055, 0.22],
    [0.044, 0.28, 0.42],
    [0.108, 0.3, 0.18],
    [0.095, 0.34, 0.42],
    [0.071, 0.39, 0.68],
    [0.003, 0.41, 0.72],
  ] as const;
  for (const item of units) {
    if (!item.raised) continue;
    for (const [j, [r, y, c]] of profile.entries()) {
      for (let k = 0; k <= 10; k++) {
        const a = (k * Math.PI) / 5;
        const x = Math.cos(a),
          z = Math.sin(a);
        const i = positions.length / 3;
        const height = item.at < 0 ? y + (j < 2 ? -0.46 : j > 2 ? 0.72 : 0) : y;
        positions.push(item.x + r * x, height, -item.at + r * z);
        anchors.push(item.x, -item.at);
        const shade = c * (0.88 + 0.14 * x + 0.18 * z);
        colors.push(shade, shade * (j > 5 ? 0.94 : 0.71), shade * (j > 5 ? 0.88 : 0.25));
        if (j && k) index.push(i - 12, i - 1, i, i - 12, i, i - 11);
      }
    }
  }
  const geo = bag.track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchors, 2));
  geo.setIndex(index);
  const mat = bag.track(new THREE.MeshBasicNodeMaterial({ vertexColors: true }));
  mat.colorNode = u.uSkyColor.mul(0.8).add(u.uSunColor.mul(max(float(0), u.uSunDir.y)));
  mat.positionNode = Fn(() => {
    return positionGeometry.add(mountingHeight(attribute('aAnchor', 'vec2'), lighting, site));
  })();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Edge light housings';
  return mesh;
}

export function createLights(site: RunwaySite, lighting: CityLighting, bag: DisposableBag) {
  const units = beacons(site);
  const u = lighting.uniforms;
  const mat = bag.track(
    new THREE.MeshBasicNodeMaterial({
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  mat.positionNode = Fn(() => {
    const center = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz;
    const delta = center.sub(cameraPosition).toConst();
    const projection = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y);
    const span = max(float(0.145), length(delta).mul(3.8).div(projection));
    const offset = cameraWorldMatrix.mul(vec4(uv().mul(span), 0, 0));
    const local = modelWorldMatrixInverse.mul(offset).xyz;
    return positionGeometry.add(local).add(mountingHeight(positionGeometry.xz, lighting, site));
  })();
  mat.colorNode = Fn(() => {
    const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1));
    const dz = eye.z.sub(positionGeometry.z);
    const range = length(cameraPosition.sub(positionWorld)).toConst();
    const tint = mix(
      attribute('aBackward', 'vec3'),
      attribute('aForward', 'vec3'),
      smoothstep(float(-16), float(16), dz),
    );
    const direction = dz.abs().div(max(float(1), range));
    const field = smoothstep(float(0.1), float(0.83), direction).mul(0.92).add(0.08);
    const falloff = smoothstep(float(380), float(5100), range).oneMinus();
    const dusk = smoothstep(float(-0.08), float(0.12), u.uSunDir.y).oneMinus();
    const radiance = mix(float(1.7), float(0.87), dusk).mul(field).mul(falloff).mul(u.uLandVisible);
    const d2 = dot(uv(), uv());
    const source = exp(d2.mul(-12))
      .mul(2.4)
      .add(exp(d2.mul(-4)).mul(0.23));
    return tint.mul(source).mul(radiance);
  })();
  const emitters = new THREE.Mesh(bag.track(beaconGeometry(units)), mat);
  emitters.renderOrder = 2;
  emitters.name = 'Threshold, touchdown and runway lighting';
  return [hardware(units, bag, lighting, site), emitters];
}
