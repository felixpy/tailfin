import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { catalogModule } from '../../../scripts/catalog-module.mjs';

const {
  module: { DisposableBag },
} = await catalogModule(process.cwd(), 'engine/core/disposable.ts');
const {
  module: { createFurniture },
} = await catalogModule(process.cwd(), 'plugins/sdk/pool/furniture.ts');
const bag = new DisposableBag();
const room = createFurniture({
  id: 'selene',
  bag,
  lighting: { sunElevation: 12, sunAzimuth: 142 },
});
const fabric = room.getObjectByName('Pool · Basket weave');
assert(fabric, 'Seat upholstery is missing');
const p = fabric.geometry.getAttribute('position'),
  index = fabric.geometry.getIndex();
const verts = [],
  indices = [],
  map = new Map();
for (let i = 0; i < index.count; i += 3) {
  const row = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
  if (
    !row.every(
      (j) => p.getY(j) >= 0.435 && p.getY(j) <= 0.449 && p.getZ(j) < -5.97 && p.getZ(j) > -7.1,
    )
  )
    continue;
  indices.push(
    row.map((j) => {
      if (!map.has(j)) {
        map.set(j, verts.length);
        verts.push([p.getX(j), p.getY(j), p.getZ(j)]);
      }
      return map.get(j);
    }),
  );
}
const highest = Math.max(...verts.map((point) => point[1]));
const centre = verts.find((point) => point[1] === highest);
assert.equal(indices.length, 96, 'Verify the sun lounger pad profile');
assert(centre);
writeFileSync(process.argv[2], JSON.stringify({ centre, verts, indices }));
console.log(centre, verts.length, indices.length);
bag.dispose();
