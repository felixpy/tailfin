import { DisposableBag } from '@engine/core/disposable';
import { DataUtils, Mesh, MeshBasicMaterial } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { corniceSection } from '@/plugins/builtin/skypark/sky-gate-eaves';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { fore, section } from '@/plugins/builtin/skypark/sky-gate-flank';
import { lowerLip, skyLounges, upperLounge } from '@/plugins/builtin/skypark/sky-gate-foredeck';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

it('keeps the interpolated shadow edge on the installed bow cornice', () => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const works = new Works('hull');
  skyLounges(works);
  const material = bag.track(new MeshBasicMaterial());
  const paint = new Proxy({} as Coatings, { get: () => material });
  const front = works.finish({ bag } as ShipContext, paint);
  const mesh = front.getObjectByName('Sky Gate • plate') as Mesh;
  const vertices = mesh.geometry.getAttribute('position');
  const { map, left, span } = corniceSection();
  bag.track(map);
  const { width, data } = map.image;
  const values = new Uint16Array(data!.buffer);
  const [, inside, outside, base] = section(upperLounge.level);
  const centre = spanX((inside + outside) / 2);
  const height = upperLounge.level + lowerLip[2][0];
  const texel = (i: number) => DataUtils.fromHalfFloat(values[i * 4]!);
  let samples = 0,
    error = 0;
  for (let i = 0; i < vertices.count; i++) {
    if (Math.abs(vertices.getY(i) - height) > 0.001) continue;
    const x = vertices.getX(i) - centre;
    const z = vertices.getZ(i) - fore;
    const radius = Math.hypot(x, z);
    const u = (x / (radius - z) - left) / span;
    if (u < 0.023 || u > 0.977) continue;
    const pixel = u * width - 0.5;
    const j = Math.floor(pixel);
    const edge = base + texel(j) + (texel(j + 1) - texel(j)) * (pixel - j);
    error = Math.max(error, Math.abs(edge - radius));
    samples++;
  }
  expect(samples).toBeGreaterThan(200);
  expect(error).toBeLessThan(0.2);
});
