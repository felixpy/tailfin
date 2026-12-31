import { DisposableBag } from '@engine/core/disposable';
import { Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { expect, it } from 'vitest';
import { bayWidth, cabins, foldMarker, storey } from '@/plugins/builtin/skypark/sky-gate-cabins';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

it.each([0, 0.72, -1.21])('keeps folded balcony vertices behind the glazing at yaw %f', (yaw) => {
  const bag = new DisposableBag();
  try {
    const work = new Works();
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const width = bayWidth * 10;
    const height = storey * 5;
    cabins(work, [0, width / 2, width], (u, h, d) => [c * d + s * u, h, c * u - s * d], {
      height,
      offset: 5,
      flip: false,
      lobby: false,
    });
    work.skin(
      'alloy',
      0xffffff,
      [0, 1],
      [0, 1],
      (u, v) => [3, v, u],
      () => [1248, 912],
    );
    const material = bag.track(new MeshStandardNodeMaterial());
    const paint = {
      rooms: material,
      ceramic: material,
      crystal: material,
      alloy: material,
    } as Coatings;
    const group = work.finish({ bag } as ShipContext, paint);
    const names = new Set<string>();
    const untouched: [string, number, number][] = [];
    let run = 0;
    let rise = 0;
    let worst = 0;
    const parts = group.children.filter((mesh): mesh is Mesh => mesh instanceof Mesh);
    for (const mesh of parts) {
      const uv = mesh.geometry.getAttribute('uv');
      const p = mesh.geometry.getAttribute('position');
      if (mesh.name === 'Sky Gate • rooms') {
        run = (uv.getX(uv.count - 1) - uv.getX(0)) * 1248;
        rise = (uv.getY(uv.count - 1) - uv.getY(0)) * 912;
        continue;
      }
      for (let i = 0; i < uv.count; ++i) {
        const u = uv.getX(i),
          v = uv.getY(i);
        if (Math.abs(u - foldMarker) >= 0.5) {
          untouched.push([mesh.name, u, v]);
          continue;
        }
        names.add(mesh.name);
        const dx = (u - foldMarker) * 16,
          dz = v;
        const depth = c * (p.getX(i) + dx) - s * (p.getZ(i) + dz);
        const y = p.getY(i);
        worst = Math.max(worst, Math.abs(depth + 0.153), Math.abs(s * dx + c * dz), -y, y - height);
      }
    }
    expect(worst).toBeLessThan(0.00055);
    expect(names).toEqual(
      new Set(['Sky Gate • ceramic', 'Sky Gate • crystal', 'Sky Gate • alloy']),
    );
    expect(run).toBeCloseTo(width, 4);
    expect(rise).toBeCloseTo(height, 4);
    expect(untouched).toEqual(Array.from({ length: 4 }, () => ['Sky Gate • alloy', 1, 1]));
  } finally {
    bag.dispose();
  }
});
