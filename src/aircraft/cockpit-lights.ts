import { PointLight, type Object3D } from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import type { Airframe } from './runtime';

interface Source {
  light: PointLight;
  mask: number;
}

function isVisible(light: Object3D, root: Object3D) {
  let parent: Object3D | null = light;
  while (parent !== root) {
    if (!parent?.visible) return false;
    parent = parent.parent;
  }
  return true;
}

export function createCockpitLights(lifetime: DisposableBag) {
  const pool: PointLight[] = [];
  const sources: Source[] = [];
  let root: Object3D | undefined;

  function reserve(count: number) {
    while (pool.length < count) pool.push(lifetime.track(new PointLight(0xffffff, 0)));
    for (let i = 0; i < count; i++) {
      const lamp = pool[i]!;
      if (root && lamp.parent !== root) {
        lamp.intensity = 0;
        root.add(lamp);
      }
    }
  }

  function release() {
    for (const { light, mask } of sources) light.layers.mask = mask;
    for (const lamp of pool) lamp.removeFromParent();
    sources.length = 0;
    root = undefined;
  }
  lifetime.add(release);

  function bind(frame: Airframe, rooms: readonly Object3D[]) {
    release();
    function collect(node: Object3D) {
      if (node instanceof PointLight && !node.castShadow && node.layers.mask === 1) {
        sources.push({ light: node, mask: node.layers.mask });
        node.layers.disableAll();
      }
    }
    for (const room of rooms) room.traverse(collect);
    if (!sources.length) return;
    const cockpit = sources.length;
    if (frame.exterior !== frame.root) frame.exterior.traverse(collect);
    root = frame.root;
    reserve(Math.max(cockpit, sources.length - cockpit));
  }

  function update() {
    if (!root) return;
    let used = 0;
    for (const { light } of sources) {
      if (!light.intensity || !isVisible(light, root)) continue;
      if (pool[used]?.parent !== root) reserve(used + 1);
      const lamp = pool[used++]!;
      lamp.color.copy(light.color);
      lamp.distance = light.distance;
      lamp.decay = light.decay;
      lamp.intensity = light.intensity;
      root.worldToLocal(light.getWorldPosition(lamp.position));
    }
    for (let i = used; i < pool.length; i++) pool[i]!.intensity = 0;
  }

  function inspect<T>(clone: () => T) {
    for (const { light, mask } of sources) light.layers.mask = mask;
    for (const lamp of pool) lamp.layers.disableAll();
    try {
      return clone();
    } finally {
      for (const { light } of sources) light.layers.disableAll();
      for (const lamp of pool) lamp.layers.set(0);
    }
  }

  return { bind, update, inspect };
}
