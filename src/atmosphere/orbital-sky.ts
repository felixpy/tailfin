import { DisposableBag } from '@engine/core/disposable';
import {
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  fwidth,
  If,
  length,
  max,
  mix,
  normalize,
  positionLocal,
  smoothstep,
  sqrt,
  uniform,
  uniformTexture,
  vec3,
} from 'three/tsl';
import * as THREE from 'three/webgpu';
import { DEG2RAD, EARTH_RADIUS_M } from './atmosphere-uniforms';
import type { OrbitImagerySource } from '@/contracts';
import { throughAtmosphere } from './orbital-limb';
import { createOrbitStream } from './orbital-stream';
import { createOrbitalImagery } from './orbital-imagery';
import { loadOrbitalMaps } from './orbital-maps';
import { deepSpace, starVisibility } from './orbital-space';
import { CLOUD_HEIGHT_KM, visibleEarth } from './orbital-surface';

const radius = EARTH_RADIUS_M / 1000;
type Direction = THREE.Node<'vec3'>;

function orbitalProjection() {
  const imagery = createOrbitalImagery();
  const observer = uniform(new THREE.Vector3(0, radius + 380, 0));
  const frame = uniform(new THREE.Matrix3());
  const light = uniform(new THREE.Vector3(0, 1, 0));
  const stars = uniform(1);
  const wind = uniform(new THREE.Matrix3());
  const maps = {
    day: uniformTexture(),
    night: uniformTexture(),
    clouds: uniformTexture(),
    detail: uniformTexture(),
  };
  const empty = maps.day.value;
  const bind = (source?: ReturnType<typeof loadOrbitalMaps>) => {
    for (const key of ['day', 'night', 'clouds', 'detail'] as const)
      maps[key].value = source?.[key] ?? empty;
  };
  const radiance = Fn(([direction]: [Direction]) => {
    const ray = normalize(frame.mul(direction)).toConst();
    const closest = observer.add(ray.mul(max(float(0), dot(observer, ray).negate()))).toConst();
    const impact = length(closest).toConst();
    const height = impact.sub(radius).toConst();
    const edge = max(float(0.01), fwidth(height).mul(0.55));
    const solid = smoothstep(edge.negate(), edge, height).oneMinus().toConst();
    const chord = (r: number) => sqrt(max(float(0), float(r).sub(impact).mul(impact.add(r))));
    const near = chord(radius).toConst();
    const normal = normalize(closest.sub(ray.mul(near))).toConst();
    const top = normalize(closest.sub(ray.mul(chord(radius + CLOUD_HEIGHT_KM)))).toConst();
    const pixelAngle = max(length(dFdx(ray)), length(dFdy(ray))).toConst();
    const color = vec3(0).toVar();
    If(solid.lessThan(1), () => {
      color.assign(deepSpace(ray, light, pixelAngle, stars));
    });
    If(height.lessThan(20), () => {
      const surface = visibleEarth(
        normal,
        top,
        light,
        ray,
        wind,
        maps,
        imagery,
        length(observer).sub(radius),
      );
      color.assign(mix(color, surface, solid));
    });
    return throughAtmosphere(color, ray, light, normal, height, near.div(radius));
  });
  return { observer, frame, light, stars, wind, bind, radiance, imagery };
}

function buildDome(
  scene: THREE.Scene,
  bag: DisposableBag,
  field: ReturnType<typeof orbitalProjection>,
) {
  const { observer, frame, light, stars, wind } = field;
  const material = bag.track(
    new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  material.colorNode = field.radiance(positionLocal);

  const geometry = bag.track(new THREE.SphereGeometry(1, 32, 20));
  const dome = new THREE.Mesh(geometry, material);
  dome.name = 'OrbitalSky';
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  scene.add(dome);
  bag.add(() => dome.removeFromParent());

  return (
    camera: THREE.PerspectiveCamera,
    position: THREE.Vector3,
    lat: number,
    lon: number,
    sun: THREE.Vector3,
    elapsed: number,
    interior: boolean,
  ) => {
    const phi = lat * DEG2RAD;
    const lambda = lon * DEG2RAD;
    const sl = Math.sin(lambda);
    const cl = Math.cos(lambda);
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    frame.value.set(cl, sl * cp, sl * sp, 0, sp, -cp, -sl, cl * cp, cl * sp);
    if (interior) observer.value.set(0, 0, 0);
    else observer.value.subVectors(camera.position, position).multiplyScalar(0.001);
    observer.value.y += radius + position.y * 0.001;
    observer.value.applyMatrix3(frame.value);
    light.value.copy(sun).applyMatrix3(frame.value).normalize();
    stars.value = starVisibility(observer.value, light.value);
    const drift = elapsed * (23 / EARTH_RADIUS_M);
    const cw = Math.cos(drift);
    const sw = Math.sin(drift);
    wind.value.set(cw, 0, -sw, 0, 1, 0, sw, 0, cw);
    dome.position.copy(camera.position);
    dome.scale.setScalar(camera.far * 0.85);
  };
}

export function createOrbitalSky(scene: THREE.Scene, bag: DisposableBag) {
  let projection: ReturnType<typeof orbitalProjection> | undefined;
  const field = () => (projection ??= orbitalProjection());
  let resources: DisposableBag | undefined;
  let maps: ReturnType<typeof loadOrbitalMaps> | undefined;
  let stream: ReturnType<typeof createOrbitStream> | undefined;
  let render: ReturnType<typeof buildDome> | undefined;

  function hide() {
    if (!resources) return;
    projection?.bind();
    projection?.imagery.bind();
    stream = undefined;
    resources.dispose();
    resources = undefined;
    maps = undefined;
    render = undefined;
  }

  bag.add(hide);
  return {
    radiance: (ray: Direction) => field().radiance(ray),
    prepareCapture: (span?: number) => {
      if (!maps) return;
      return Promise.all([maps.prepareCapture(), stream?.prepare(span !== undefined)]).then(
        ([base, extra]) => ({ ...base, ...extra }),
      );
    },
    endCapture: () => stream?.unlock(),
    get visible() {
      return Boolean(render);
    },
    set visible(value: boolean) {
      if (!value) hide();
      else if (!render && !bag.isDisposed) {
        resources = new DisposableBag();
        maps = loadOrbitalMaps(resources);
        field().bind(maps);
        render = buildDome(scene, resources, field());
      }
    },
    update(
      camera: THREE.PerspectiveCamera,
      position: THREE.Vector3,
      lat: number,
      lon: number,
      sun: THREE.Vector3,
      elapsed: number,
      interior = false,
      source?: OrbitImagerySource,
      height = 1080,
    ) {
      if (!render || !resources || !projection) return;
      render(camera, position, lat, lon, sun, elapsed, interior);
      if (!source) return;
      const { observer, frame, light, imagery } = projection;
      if (!stream) {
        stream = createOrbitStream(resources, imagery.pages);
        imagery.bind(stream.atlas);
      }
      stream.update(camera, observer.value, frame.value, light.value, height, source);
    },
  };
}
