import * as T from 'three/webgpu';
import { mix, vec3 } from 'three/tsl';
import type { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB } from '@engine/three/asset-loader';
import { createPaint } from '@engine/three/canvas-texture';
import { ASSET_BASE } from '@/config/constants';
import { defaultOutfit, type GearSubject, type Outfit } from '@/gameplay/wardrobe';
import { characterFor, platformGoggles, type CharacterId } from '@/gameplay/characters';
import { loadFlightGear } from '@/plugins/catalog';
import type { VehicleContext } from '@/plugins/sdk';
import type { GearFrame } from '@/plugins/sdk/gear-view';
import type { GearPreview } from './hangar-controls';

const studio: NonNullable<VehicleContext['reflectSky']> = (_at, d) => {
  const loft = d.y.smoothstep(-0.1, 0.66);
  const window = d.x
    .add(d.y.mul(0.18))
    .add(0.41)
    .abs()
    .smoothstep(0.097, 0.123)
    .oneMinus()
    .mul(d.y.smoothstep(-0.21, -0.19))
    .mul(d.y.smoothstep(0.76, 0.82).oneMinus());
  const fill = d.y
    .sub(0.34)
    .abs()
    .smoothstep(0.045, 0.071)
    .oneMinus()
    .mul(d.x.smoothstep(-0.33, 0.22));
  return mix(vec3(0.035, 0.054, 0.082), vec3(0.48, 0.68, 0.89), loft)
    .add(vec3(4.9, 4.21, 3.61).mul(window))
    .add(vec3(1.47, 2.18, 3.31).mul(fill));
};

function rig(scene: T.Scene, bag: DisposableBag) {
  const { ctx, texture } = createPaint(64, 512, bag, false);
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#182738');
  gradient.addColorStop(0.37, '#253c50');
  gradient.addColorStop(0.82, '#142536');
  gradient.addColorStop(1, '#0c1726');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 512);
  texture.flipY = true;
  scene.background = texture;
  const key = new T.DirectionalLight(0xfff0de, 2.74);
  key.position.set(-3.86, 4.81, 3.85);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.bias = -0.00015;
  key.shadow.normalBias = 0.00145;
  key.shadow.radius = 3;
  Object.assign(key.shadow.camera, {
    left: -1.51,
    right: 1.51,
    bottom: -1.51,
    top: 1.51,
    near: 0.05,
    far: 14,
  });
  key.shadow.camera.updateProjectionMatrix();
  bag.add(() => key.shadow.dispose());
  const rim = new T.DirectionalLight(0xbadffe, 2.81);
  rim.position.set(2.73, 3.22, -3.87);
  const side = new T.DirectionalLight(0xffddb8, 1.01);
  side.position.set(-4, -1.33, -3.9);
  scene.add(new T.HemisphereLight(0xe1edff, 0xb3c9ef, 1.29), key, rim, side);
  return key;
}

export async function createGearPreview(
  renderer: T.WebGPURenderer,
  canvas: HTMLCanvasElement,
  kit: GearSubject,
  bag: DisposableBag,
  load = loadCompressedGLB,
  characterId?: CharacterId,
): Promise<GearPreview | undefined> {
  const air = kit === 'air';
  const path = air
    ? 'skypark/jumper.glb'
    : kit === 'freedive'
      ? 'pool/diver.glb'
      : characterFor(characterId).swimmer;
  const [factory, model, lenses] = await Promise.all([
    air
      ? loadFlightGear().then((m) => m.flightGear)
      : import('@/plugins/sdk/pool/gear-inspection').then((m) => m.waterGear),
    load(ASSET_BASE + '/plugins/' + path, bag),
    kit === 'platform' ? load(ASSET_BASE + '/plugins/' + platformGoggles, bag) : undefined,
  ]);
  if (bag.isDisposed) return;
  let paint: Outfit = defaultOutfit;
  const stage = factory(
    {
      model,
      bag,
      id: kit,
      outfit: () => paint,
      character: () => characterId,
      reflectSky: studio,
      lighting: { sunElevation: 36, sunAzimuth: 215 },
      sampleElevation: () => 0,
      reduceFlashes: () => true,
    },
    lenses,
  );
  const scene = new T.Scene();
  scene.add(stage.root);
  const key = rig(scene, bag);
  const camera = new T.PerspectiveCamera(29, 1, 0.011, 69);
  camera.userData['crewPortrait'] = true;
  const target = bag.track(new T.CanvasTarget(canvas));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const start = performance.now();
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    frame = 0,
    last = 0;
  let shot: GearFrame | undefined;
  function draw(now: number) {
    frame = 0;
    if (bag.isDisposed || !shot) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!reduced.matches) schedule();
    if (!width || !height || (last && now - last < 1000 / 31)) return;
    last = now;
    stage.update(reduced.matches ? 0 : (now - start) / 1000);
    camera.aspect = width / height;
    const span = Math.max(shot.height, shot.width / camera.aspect);
    const distance = span / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * zoom);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw).add(shot.target);
    camera.lookAt(shot.target);
    camera.updateProjectionMatrix();
    const ratio = Math.min(2.2, 1960 / Math.max(width, height));
    const old = renderer.getCanvasTarget();
    try {
      renderer.setCanvasTarget(target);
      if (
        canvas.width !== Math.floor(width * ratio) ||
        canvas.height !== Math.floor(height * ratio)
      )
        target.setDrawingBufferSize(width, height, ratio);
      renderer.render(scene, camera);
    } finally {
      renderer.setCanvasTarget(old);
    }
  }
  function schedule() {
    if (!frame && !bag.isDisposed) frame = requestAnimationFrame(draw);
  }
  function request() {
    last = 0;
    schedule();
  }
  const observer = new ResizeObserver(request);
  observer.observe(canvas);
  bag.add(() => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    scene.clear();
  });
  return {
    focus(part) {
      shot = stage.focus(part);
      key.castShadow = part !== 'canopy';
      yaw = shot.yaw;
      pitch = shot.pitch;
      zoom = 1;
      request();
    },
    paint(next) {
      paint = next;
      request();
    },
    orbit(dx, dy) {
      yaw -= dx * 0.008;
      pitch = T.MathUtils.clamp(
        pitch + dy * 0.006,
        shot?.pitchRange?.[0] ?? -1.48,
        shot?.pitchRange?.[1] ?? 1.48,
      );
      request();
    },
    zoom(factor) {
      zoom = T.MathUtils.clamp(zoom * factor, 0.43, 3.2);
      request();
    },
  };
}
