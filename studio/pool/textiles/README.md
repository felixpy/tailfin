# Pool textiles

The cloth, folds and 40 mm loop swatch are original geometry and texture data. The [Isabella hotel towel specification](https://www.cleanservices.co.uk/assets/downloads/CLEAN_part-of-the-Alsco-family_Towels_ISABELLA.pdf) informed the scale and twin-stitched hems. No product images are included.

## Placement

Call [`addPoolTowels`](../../../src/plugins/sdk/pool/towels.ts) once per batch. Pass the pool room itself so that the towels use its local light field. All dimensions are in metres.

```ts
import { addPoolTowels } from './towels';

void addPoolTowels(ctx, room, [
  { kind: 'drape', x: 6.103, y: 0.4325, z: 0.81 },
  { kind: 'stack', x: -6.57, y: 0.466, z: -5.25, yaw: 0.06 },
]);
```

The drape starts at the top lip, extends 0.75 m inward along +X and hangs 0.33 m down the −X face. The stack of three folded towels is centred on its bottom face and needs a 0.38 × 0.30 m footprint. Yaw is in radians around +Y. Use `seat: 'gallery'` for a stack on the cedar slats, `'window'` for the teak slats or `'flat'` for a solid surface. The slatted contact projections follow the pool’s plank spacing and corner profiles.

## Rebuild and inspect

Run from the repository root with Blender 5.3 and its bundled Python. The selected cloth frame holds the gathered edge after its first swing. Keep scratch files outside the checkout.

```sh
out=$(mktemp -d)
blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/settle.py -- "$out"
blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/bake.py -- "$out/settled-65.npy" src/plugins/sdk/pool/towels.bin
blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/preview.py -- "$out/settled-65.npy" "$out/pair.png" pair 1080 14
```

The bake checks the quantized triangles for self-intersections, tests seat clearance and casts rays for ambient occlusion and contact masks. The game loads the gzip payload on demand. Cycles preview shots include `pair`, `drop`, `top`, `stack` and `band`. They use a neutral test bench and studio light.
