import {
  Group,
  Mesh,
  Line,
  Points,
  Sprite,
  PerspectiveCamera,
  Texture,
  type Material,
  type Camera,
  type Object3D,
  type Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import type { Airframe } from './runtime';

type Renderer = Pick<WebGPURenderer, 'compileAsync' | 'initTexture' | 'getRenderTarget'>;
type Draw = Mesh | Line | Points | Sprite;

export function cockpitRooms(frame: Airframe): readonly Object3D[] {
  if (frame.eye?.children.length) return frame.eye.visible ? frame.eye.children : [frame.eye];
  const deck = frame.root.getObjectByName('FlightDeck');
  return deck ? [deck] : [];
}

function idle(callback: () => void) {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(callback, { timeout: 300 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(callback, 42);
  return () => clearTimeout(id);
}

function draws(rooms: readonly Object3D[]) {
  const list: Draw[] = [];
  function visit(node: Object3D) {
    if (!node.visible) return;
    if (
      node instanceof Mesh ||
      node instanceof Line ||
      node instanceof Points ||
      node instanceof Sprite
    ) {
      list.push(node);
      return;
    }
    for (const child of node.children) visit(child);
  }
  for (const room of rooms) {
    if (!room.visible) for (const child of room.children) visit(child);
  }
  return list;
}

function largeMaps(batch: readonly Draw[], seen: WeakSet<Texture>) {
  const textures = new Set<Texture>();
  function visit(material: Material) {
    if (!material.visible) return;
    for (const key of ['map', 'emissiveMap', 'normalMap'] as const) {
      const map = (material as Material & Partial<Record<typeof key, Texture>>)[key];
      if (!(map instanceof Texture) || map.isRenderTargetTexture || seen.has(map)) continue;
      const size = map.image as { width?: number; height?: number } | undefined;
      if (!size?.width || !size.height || size.width * size.height < 512 * 512) continue;
      textures.add(map);
    }
  }
  for (const mesh of batch) {
    if (Array.isArray(mesh.material)) mesh.material.forEach(visit);
    else visit(mesh.material);
  }
  return [...textures];
}

interface Work {
  rooms: readonly Object3D[];
  frame: Airframe;
  span: number;
  retain: () => () => void;
  pending?: Draw[];
  batch?: Draw[];
  uploads?: Texture[];
}

export function createCockpitWarmup(renderer: Renderer, scope: DisposableBag) {
  const warmed = new WeakSet<Airframe>();
  const seen = new WeakSet<Texture>();
  const view = new PerspectiveCamera(95, 1, 0.01, 1000000);
  let work: Work | undefined;
  let busy = false;
  let cancel: (() => void) | undefined;

  function pause() {
    cancel?.();
    cancel = undefined;
  }

  function bind(
    frame: Airframe,
    rooms: readonly Object3D[],
    span: number,
    retain: () => () => void,
  ) {
    pause();
    work = rooms.length && !warmed.has(frame) ? { frame, rooms, span, retain } : undefined;
  }
  scope.add(() => {
    pause();
    work = undefined;
  });

  async function run(job: Work, scene: Scene, camera: Camera) {
    cancel = undefined;
    if (
      job !== work ||
      scope.isDisposed ||
      globalThis.document?.hidden ||
      renderer.getRenderTarget()
    )
      return;
    const { frame, rooms } = job;
    if (!frame.root.visible || frame.action?.following || rooms.every((room) => room.visible))
      return;
    job.pending ??= draws(rooms);
    if (!job.batch?.length) {
      job.batch = job.pending.splice(0, 10);
      job.uploads = largeMaps(job.batch, seen);
    }
    const map = job.uploads?.pop();
    if (map) {
      renderer.initTexture(map);
      seen.add(map);
      return;
    }
    if (job.batch.length) {
      const list = new Group();
      list.matrixWorldAutoUpdate = false;
      list.children.push(...job.batch);
      view.layers.mask = camera.layers.mask;
      frame.root.getWorldPosition(view.position);
      view.position.z += Math.max(16, job.span * 2);
      const release = job.retain();
      busy = true;
      try {
        await renderer.compileAsync(list, view, scene);
        job.batch.length = 0;
      } finally {
        busy = false;
        release();
      }
    }
    if (!job.pending.length) {
      warmed.add(frame);
      if (work === job) work = undefined;
    }
  }

  function afterPresent(scene: Scene, camera: Camera) {
    const job = work;
    if (!job) return;
    if (!job.frame.root.visible || job.frame.action?.following) {
      pause();
      return;
    }
    if (job.rooms.every((room) => room.visible)) {
      pause();
      warmed.add(job.frame);
      work = undefined;
      return;
    }
    if (!busy && !cancel && !globalThis.document?.hidden)
      cancel = idle(() => {
        void run(job, scene, camera).catch(() => {
          if (work === job) work = undefined;
        });
      });
  }
  return { bind, pause, afterPresent };
}
