# Aircraft and media

## Add paint or an aircraft

Pair a [livery](../src/config/liveries.catalog.ts) with compatible [aircraft](../src/config/fleet.catalog.ts). Bind each airframe to its [assembly and controls](../src/aircraft/registry.ts). Inspect the silhouette and hinge motion under low sun. Check lettering on both sides in the simulator, where [paint](../src/aircraft/flight-livery.ts) follows the model’s UVs. The Cirrus registration is [baked into its texture](../studio/sr22t/textures_livery.py).

## Rebuild

These commands replace the corresponding files in `public/assets/aircraft/`. The Python scripts locate Blender automatically or use `BLENDER_BIN`. Run either with `--help` for render and texture options.

```sh
python3 studio/sr22t/build.py
python3 studio/a350/build.py
pnpm exec vitest run tests/assets.test.ts
```

To rebuild the piano bank, run `python3 studio/audio/build_piano.py Samples` with FFmpeg and the [Salamander Grand Piano v3 recordings](third-party.md#sound).
