import {
  type BufferGeometry,
  DoubleSide,
  Group,
  type Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { lounge } from '@/plugins/builtin/skypark/promenade-furniture';
import { Kit, rad } from '@/plugins/builtin/skypark/promenade-furniture-kit';
import { galleryArc, promenade, promenadePoint } from '@/plugins/builtin/skypark/promenade-layout';
import { bolster } from '@/plugins/builtin/skypark/promenade-tailoring';
import { settleLeather } from '@/plugins/builtin/skypark/promenade-upholstery';
import { DisposableBag } from '@/plugins/sdk';

function alcove() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const seats = new Kit(3.282);
  seats.angle = galleryArc.lounge * rad;
  lounge(seats, new Kit(), 1);
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const mesh = seats.bake({ bag }, new Group(), material, 'seating') as Mesh<BufferGeometry>;
  settleLeather(mesh.geometry);
  return mesh;
}

it('loads the coffee side more than the quiet middle seats without moving the glued underside', () => {
  const g = alcove().geometry;
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  const cut = g.getAttribute('joinery'),
    coat = g.getAttribute('coat');
  const stations = Array.from({ length: 4 }, () => ({ compression: 0, roughness: 1 }));
  let anchored = 0,
    maxDrift = 0,
    maxError = 0;
  const normal = new Vector3();
  for (let i = 0; i < p.count; i++) {
    if (coat.getZ(i) !== 2) continue;
    maxError = Math.max(maxError, Math.abs(normal.fromBufferAttribute(n, i).length() - 1));
    const y = cut.getY(i);
    const shift = y + promenade.floor - p.getY(i);
    if (y < 0.33) {
      anchored++;
      maxDrift = Math.max(maxDrift, Math.abs(shift));
    }
    if (y < 0.49 || y > 0.53 || cut.getZ(i) < 0.795) continue;
    const pad = stations[Math.floor(cut.getX(i) / 0.875) + 2]!;
    pad.compression = Math.max(pad.compression, shift);
    pad.roughness = Math.min(pad.roughness, coat.getX(i));
  }
  expect(anchored).toBeGreaterThan(0);
  expect(maxDrift).toBeLessThan(0.00002);
  expect(maxError).toBeLessThan(0.00001);
  const coffee = stations[3]!;
  expect(coffee.compression).toBeGreaterThan(0.018);
  expect(coffee.compression).toBeLessThan(0.032);
  for (const pad of stations.slice(0, 3)) {
    expect(pad.compression).toBeLessThan(0.67 * coffee.compression);
    expect(pad.roughness).toBeGreaterThan(coffee.roughness + 0.038);
  }
});

it('keeps the tilted cushion and lumbar roll seated against the depressed leather', () => {
  const mesh = alcove();
  const coat = mesh.geometry.getAttribute('coat'),
    normal = mesh.geometry.getAttribute('normal');
  function gap(x: number, z: number, layer: number) {
    const angle = galleryArc.lounge * rad - x / promenade.inside;
    const start = promenadePoint(promenade.inside + z, promenade.floor + 0.36, angle);
    const hits = new Raycaster(start, new Vector3(0, 1, 0), 0, 0.21).intersectObject(mesh);
    const seat = hits.find(
      (hit) => coat.getZ(hit.face!.a) === 2 && normal.getY(hit.face!.a) > 0.9,
    )!;
    const contact = hits.find(
      (hit) => coat.getZ(hit.face!.a) === layer && normal.getY(hit.face!.a) < -0.61,
    )!;
    return contact.distance - seat.distance;
  }
  const gaps = [-0.75, -0.33, 0, 0.33, 0.75].flatMap((t) => [
    gap(bolster.x - 0.095 + 0.231 * t, bolster.z + 0.161 - 0.036 * t, 4),
    gap(1.29 + 0.34 * t, 0.606 - 0.034 * t, 2),
  ]);
  expect(Math.max(...gaps)).toBeLessThan(0.002);
  expect(Math.min(...gaps)).toBeGreaterThan(-0.008);
});
