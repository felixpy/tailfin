import * as THREE from 'three/webgpu';
import { abs, float, Fn, max, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { CLIPMAP_HALF_CELLS, CLIPMAP_HOLE_HALF } from '../world-constants';
import { createTerrainPositionNode } from '../terrain/terrain-dem-sampler';
import type { CityLighting } from '../city/city-material';
import type { Trees } from './trees';

const WIDTH = 1792;
const SIZE = 1024;

export function createWoodlandShadows(
  lighting: CityLighting,
  trees: Trees,
  clipmap: THREE.BufferGeometry,
) {
  const scene = new THREE.Scene();
  scene.add(trees.caster);
  const target = new THREE.RenderTarget(SIZE, SIZE, {
    format: THREE.RedFormat,
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });
  target.texture.name = 'Canopy shadow heights';
  const { lightOrigin, incline } = trees;
  const { uniforms: u, samplers } = lighting;
  const camera = new THREE.OrthographicCamera(
    -WIDTH / 2,
    WIDTH / 2,
    WIDTH / 2,
    -WIDTH / 2,
    1,
    21000,
  );
  camera.up.set(0, 0, -1);

  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'aGridPos', 'aRingMeta'])
    geometry.setAttribute(name, clipmap.getAttribute(name));
  geometry.setIndex(clipmap.getIndex());
  geometry.setDrawRange(0, 24 * (2 * CLIPMAP_HALF_CELLS ** 2 - CLIPMAP_HOLE_HALF ** 2));
  const overlay = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -1,
  });
  overlay.positionNode = createTerrainPositionNode(u.uCamXZ, samplers.sampleTerrainDemTSL);
  overlay.colorNode = vec3(0.004, 0.007, 0.012);
  overlay.opacityNode = Fn(() => {
    const point = positionWorld.sub(lightOrigin);
    const uv = point.xz.sub(incline.mul(point.y)).div(WIDTH).add(0.5).toVar();
    const v = abs(uv.sub(0.5));
    const margin = smoothstep(float(0.29), float(0.49), max(v.x, v.y)).oneMinus();
    const shade = float(0).toVar();
    for (const [x, y] of [
      [0.55, 0.19],
      [-0.19, 0.55],
      [-0.55, -0.19],
      [0.19, -0.55],
    ] as const) {
      const depth = texture(target.texture, uv.add(vec2(x / SIZE, y / SIZE))).level(float(0)).x;
      shade.addAssign(smoothstep(float(2.1), float(6.2), depth.sub(positionWorld.y)));
    }
    return shade
      .mul(margin)
      .mul(0.095)
      .mul(smoothstep(float(0.057), float(0.32), u.uSunDir.y));
  })();
  const receiver = new THREE.Mesh(geometry, overlay);
  receiver.frustumCulled = false;
  receiver.renderOrder = -4;
  receiver.visible = false;
  receiver.name = 'Woodland shadow receiver';
  let lastDraw = -Infinity;
  const sun = new THREE.Vector3();
  let stale = true;
  function render(renderer: THREE.WebGPURenderer, altitude: number) {
    const light = u.uSunDir.value;
    const elapsed = u.uElapsed.value;
    receiver.visible = light.y > 0.057 && trees.active;
    if (!receiver.visible) return;
    if (!stale && Math.abs(elapsed - lastDraw) < 0.29 && sun.distanceToSquared(light) < 0.000004)
      return;
    sun.copy(light);
    const snap = (t: number) => (Math.round((t * SIZE) / WIDTH) * WIDTH) / SIZE;
    const center = lightOrigin.value;
    center.set(snap(trees.eye.value.x), snap(altitude), snap(trees.eye.value.z));
    incline.value.set(light.x, light.z).divideScalar(Math.max(light.y, 0.19));
    camera.position.set(center.x, 12000, center.z);
    camera.lookAt(center);
    const previous = THREE.RendererUtils.resetRendererState(
      renderer,
      THREE.RendererUtils.saveRendererState(renderer),
    );
    try {
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      lastDraw = elapsed;
      stale = false;
    } finally {
      THREE.RendererUtils.restoreRendererState(renderer, previous);
    }
  }
  return {
    receiver,
    render,
    invalidate() {
      stale = true;
    },
    dispose() {
      scene.clear();
      overlay.dispose();
      target.dispose();
      geometry.dispose();
    },
  };
}
