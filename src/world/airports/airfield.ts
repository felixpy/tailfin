import { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import {
  abs,
  cameraPosition,
  dot,
  float,
  Fn,
  fwidth,
  length as magnitude,
  max,
  mix,
  modelWorldMatrix,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { CityLighting } from '../city/city-material';
import { createGroundShadow } from '../terrain/approach-detail';
import { vnoise2TSL } from '../terrain/terrain-geometry';
import type { RunwaySite } from './strip';
import { paintApron, plan } from './paint';
import { createLights } from './lights';

export function apronGeometry(site: RunwaySite) {
  const { parts, left, right, gutter } = plan;
  const length = site.length / parts;
  const span = left + right;
  const edge = 72;
  const columns = [
    -edge,
    -60,
    -48,
    ...Array.from({ length: 13 }, (_, i) => (i * span) / 12 - left),
    edge,
  ];
  const count = Math.ceil(length / 8);
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  for (let section = 0; section < parts; section++) {
    for (let row = 0; row <= count; row++) {
      const y = (row * length) / count;
      for (const [col, x] of columns.entries()) {
        const pct = THREE.MathUtils.clamp((x + left) / span, 0, 1);
        const i = positions.length / 3;
        const prev = i - columns.length;
        positions.push(x, 0, -y - section * length);
        uvs.push((section + pct) / parts, (gutter + y) / (length + 2 * gutter));
        if (col && row) indices.push(prev - 1, prev, i, prev - 1, i, i - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createAirfield(
  site: RunwaySite,
  lighting: CityLighting,
  sun?: THREE.DirectionalLight,
) {
  const bag = new DisposableBag();
  const root = new THREE.Group();
  const map = bag.track(paintApron(site));
  const surface = bag.track(
    new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -2,
      polygonOffsetFactor: -1,
    }),
  );
  surface.name = 'Runway surface';
  const { uniforms: u, applyAerialPerspective, sampleCloudShadow } = lighting;
  const shadow = createGroundShadow(sun);

  surface.positionNode = Fn(() => {
    const p = modelWorldMatrix.mul(vec4(positionLocal, 1)).xz.sub(cameraPosition.xz);
    return positionLocal.sub(vec3(0, dot(p, p).div(2 * 6_371_000), 0));
  })();
  const pavement = texture(map, uv());
  const range = magnitude(positionWorld.sub(cameraPosition));
  const fade = smoothstep(float(3900), float(6750), range).oneMinus();
  const edge = smoothstep(float(43), float(61), positionLocal.x).oneMinus();
  const lateral = abs(positionLocal.x);
  const planAlpha = pavement.a
    .mul(edge)
    .mul(smoothstep(float(31), float(35), positionLocal.x.negate()).oneMinus());
  const grass = smoothstep(float(35), float(71), lateral)
    .oneMinus()
    .mul(smoothstep(float(0), float(15), positionLocal.z.negate()))
    .mul(smoothstep(float(0), float(12), positionLocal.z.add(site.length)));
  surface.opacityNode = mix(grass.mul(0.84), float(1), planAlpha).mul(fade).mul(u.uLandVisible);
  surface.colorNode = Fn(({ renderer }) => {
    const wp = positionWorld;
    const toEye = normalize(cameraPosition.sub(wp));
    const p = positionLocal.xz;
    const footprint = magnitude(fwidth(p)).toConst();
    const coarse = vnoise2TSL(p.mul(vec2(0.74, 0.12))).sub(0.5);
    const grain = vnoise2TSL(p.mul(14))
      .sub(0.5)
      .mul(smoothstep(float(0.025), float(0.16), footprint).oneMinus());
    const centre = abs(p.x).lessThan(site.asphaltWidth / 2);
    const wet = u.uRainWetness.mul(coarse.mul(0.34).add(0.85)).toConst();
    const grassBunch = vnoise2TSL(p.mul(vec2(0.42, 0.57)))
      .sub(0.5)
      .mul(smoothstep(float(0.48), float(4.1), footprint).oneMinus());
    const bands = sin(p.x.mul(0.63).add(coarse.mul(0.16))).mul(
      smoothstep(float(1.42), float(7), footprint).oneMinus(),
    );
    const warm = vnoise2TSL(p.mul(vec2(0.087, 0.027)));
    const lawn = mix(vec3(0.139, 0.154, 0.067), vec3(0.295, 0.254, 0.142), warm).mul(
      grassBunch.mul(0.32).add(bands.mul(0.06)).add(grain.mul(0.27)).add(1),
    );
    const shoulder = mix(
      vec3(0.135, 0.126, 0.099),
      lawn,
      smoothstep(float(30), float(31.5), lateral),
    );
    const albedo = mix(shoulder, pavement.rgb, planAlpha)
      .mul(coarse.mul(0.18).add(grain.mul(0.46)).add(1))
      .mul(wet.mul(0.31).oneMinus())
      .toConst();
    const occ = max(sampleCloudShadow(wp.xz, float(site.elevation)), float(0.24)).toVar();
    if (renderer.shadowMap.enabled) shadow(occ, range, float(0), u.uSunDir.y);
    const sunlight = occ.mul(max(u.uSunDir.y, float(0))).mul(u.uSunColor);
    const ambient = mix(albedo, albedo.sqrt().mul(0.61), float(0.27)).mul(u.uSkyColor).mul(0.93);
    const spec = pow(
      max(normalize(toEye.add(u.uSunDir)).y, float(0)),
      mix(float(18), float(185), wet),
    );
    const gloss = centre.select(float(0.022), float(0.012)).add(wet.mul(0.16));
    const lit = albedo.mul(sunlight).add(ambient).add(spec.mul(gloss).mul(sunlight));
    return applyAerialPerspective(lit, wp);
  })();
  const mesh = new THREE.Mesh(bag.track(apronGeometry(site)), surface);
  mesh.name = site.ident + ' pavement and exits';
  mesh.renderOrder = 1;
  root.add(mesh, ...createLights(site, lighting, bag));
  return { root, dispose: () => bag.dispose() };
}
