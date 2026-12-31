# Orbital pool luggage

The [runtime](../../../src/plugins/sdk/pool/orbit-luggage.ts) loads an original soft nylon swim bag, a folded swim layer and a loose terry hand towel for Selene. The single indexed mesh uses the pool light field and a second draw projects contact occlusion onto the actual cushion triangles.

Call `void addOrbitLuggage(ctx, room)` after adding the furniture and orbital light to the local room group. The loader skips other craft and cancels its request when the room is disposed.

## Rebuild

From the repository root, use the installed Node dependencies and Blender 5.3 with bundled Python. The first step extracts the cushion crown from `createFurniture`. Repeat it if the lounger changes.

```sh
out=$(mktemp -d)
node studio/pool/textiles/orbit-seat.mjs "$out/seat.json"
blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/orbit_drape.py -- "$out"
blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/orbit_bake.py -- "$out" src/plugins/sdk/pool/orbit-luggage.bin
```

The pattern script shapes the gussets, zipper tracks, lining, webbing, seams and swim layer. Blender Cloth settles the hand towel at the opening. The bake tests cushion clearance and towel intersections after quantization, computes local occlusion, and packs the metric UVs, palette, geometry and two weave maps.

## Inspect

The two Cycles views show a standing approach and the pocket seam at approximately 2 m and 40 cm. The background is a neutral test stand.

```sh
for shot in distance close
do
  blender -b --factory-startup --threads 4 --python-exit-code 1 --python studio/pool/textiles/orbit_review.py -- "$out" 10 "$out/$shot.png" "$shot" 1000 15
done
```
