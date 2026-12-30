import { DisposableBag } from '@engine/core/disposable';
import {
  DataTexture,
  LinearMipmapLinearFilter,
  type Node,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  TextureNode,
} from 'three/webgpu';
import { expect, it } from 'vitest';
import { finishes } from '@/plugins/builtin/skypark/corona-finishes';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

function coverage(root: Node | null, format: number) {
  const nodes = new Set<Node>(root ? [root] : []);
  for (const node of nodes) {
    if (
      node instanceof TextureNode &&
      node.value instanceof DataTexture &&
      node.value.format === format
    ) {
      return node.value;
    }
    for (const child of node.getChildren()) nodes.add(child);
  }
  throw new Error('Missing coverage texture');
}

it('preserves the projected area of the clipped cells, tabs and upper panes across mip levels', () => {
  const bag = new DisposableBag();
  try {
    const { array, suites } = finishes({ bag } as ShipContext);
    const contacts = coverage(array.colorNode, RedFormat);
    const windows = coverage(suites.emissiveNode, RGBAFormat);
    for (const map of [contacts, windows]) {
      expect(map.generateMipmaps).toBe(true);
      expect(map.minFilter).toBe(LinearMipmapLinearFilter);
      expect([map.wrapS, map.wrapT]).toEqual([RepeatWrapping, RepeatWrapping]);
    }
    const wafer = contacts.image.data;
    const rooms = windows.image.data;
    if (!(wafer instanceof Uint8Array) || !(rooms instanceof Uint8Array))
      throw new Error('Expected linear coverage');
    const mean = wafer.reduce((sum, x) => sum + x, 0) / (255 * wafer.length);
    const gap = 1 - 0.966 ** 2 + 2 * 0.124 ** 2;
    const tabs = 2 * 0.016 * 0.966;
    expect(mean).toBeCloseTo(0.61 * gap + 0.45 * tabs, 3);

    const period = windows.image.height / 32;
    const stride = 4 * windows.image.width;
    for (let floor = 0; floor < 32; floor++) {
      let upper = 0;
      const offset = floor * period * stride;
      for (let i = offset + 3; i < offset + period * stride; i += 4) upper += rooms[i]!;
      expect(upper / (255 * period * windows.image.width)).toBeCloseTo(0.285, 3);
    }
  } finally {
    bag.dispose();
  }
});
