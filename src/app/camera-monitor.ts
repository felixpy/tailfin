import * as T from 'three/webgpu';
import type { ThreeWebGPUContext } from '@engine/three/ThreeWebGPUViewport';
import type { AtmosphereCloudsHandle } from '@/contracts';
import type { CameraFeed } from '@/plugins/sdk';

type Viewport = Pick<ThreeWebGPUContext, 'scene' | 'renderer' | 'camera' | 'disposables'>;
type Weather = Pick<AtmosphereCloudsHandle, 'createMonitorNode' | 'sunLight'>;

function capturePass({ renderer, scene, disposables }: Viewport, weather: Weather) {
  const size = new T.Vector2();
  const width = 640,
    height = 360;
  const eye = new T.PerspectiveCamera(40, width / height, 1, 360000);
  eye.coordinateSystem = renderer.coordinateSystem;
  const depth = new T.DepthTexture(width, height, T.FloatType);
  const raw = disposables.track(
    new T.RenderTarget(width, height, {
      type: T.HalfFloatType,
      depthTexture: depth,
    }),
  );
  const image = disposables.track(
    new T.RenderTarget(width, height, {
      type: T.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    }),
  );
  raw.texture.name = 'Exterior camera · light';
  image.texture.name = 'Exterior camera · display';
  image.texture.repeat.y = -1;
  image.texture.offset.y = 1;
  const composite = disposables.track(new T.NodeMaterial());
  composite.name = 'Exterior camera · cloud cover';
  composite.fragmentNode = weather.createMonitorNode(raw.texture, depth, eye);
  const quad = new T.QuadMesh(composite);
  const saved = T.RendererUtils.saveRendererState(renderer);
  const visible: boolean[] = [];
  return (feed: CameraFeed) => {
    let unit = 40;
    if (feed.focused) {
      renderer.getDrawingBufferSize(size);
      const fit = Math.min(size.x / 16, size.y / 9) * (5 / 6);
      unit = T.MathUtils.clamp(Math.ceil(fit / 8) * 8, 56, 88);
    }
    const source = feed.focused ? 2 * unit : unit;
    if (image.width !== 16 * unit) {
      raw.setSize(16 * source, 9 * source);
      image.setSize(16 * unit, 9 * unit);
    }
    feed.aim(eye);
    const shadow = weather.sunLight.shadow;
    const { autoUpdate, needsUpdate } = shadow;
    T.RendererUtils.resetRendererState(renderer, saved);
    try {
      shadow.autoUpdate = shadow.needsUpdate = false;
      feed.hide.forEach((part, i) => {
        visible[i] = part.visible;
        part.visible = false;
      });
      renderer.setRenderTarget(raw);
      renderer.render(scene, eye);
      renderer.setRenderTarget(image);
      quad.render(renderer);
    } finally {
      shadow.autoUpdate = autoUpdate;
      shadow.needsUpdate = needsUpdate;
      feed.hide.forEach((part, i) => {
        part.visible = visible[i]!;
      });
      T.RendererUtils.restoreRendererState(renderer, saved);
    }
    return image.texture;
  };
}

export function createCameraMonitor(ctx: Viewport, weather: Weather) {
  const { camera } = ctx;
  const frustum = new T.Frustum();
  const projection = new T.Matrix4();
  const normal = new T.Vector3(),
    offset = new T.Vector3();
  function inSight(screen: T.Object3D) {
    for (let part = screen.parent; part; part = part.parent) if (!part.visible) return false;
    screen.getWorldDirection(normal);
    offset.setFromMatrixPosition(screen.matrixWorld).sub(camera.position);
    if (offset.dot(normal) >= 0) return false;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    return frustum.intersectsObject(screen);
  }

  let capture: ReturnType<typeof capturePass> | undefined;
  let source: CameraFeed | undefined;
  let last = -Infinity,
    due = -Infinity,
    channel = -1,
    focused = false;
  ctx.disposables.add(() => source?.present(null));
  return (feed: CameraFeed | undefined, elapsed: number) => {
    if (source !== feed) {
      source?.present(null);
      source = feed;
      last = -Infinity;
    }
    if (!feed || !inSight(feed.screen)) return;
    const same =
      last !== -Infinity && elapsed >= last && focused === feed.focused && channel === feed.channel;
    const interval = 1 / (feed.focused ? 15 : 8);
    if (same && elapsed + 1e-6 < due) return;
    capture ??= capturePass(ctx, weather);
    feed.present(capture(feed));
    due = (same && elapsed < due + interval ? due : elapsed) + interval;
    last = elapsed;
    focused = feed.focused;
    channel = feed.channel;
  };
}
