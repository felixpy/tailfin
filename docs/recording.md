# Recording a flight

Start `pnpm build && pnpm preview`. With WebGPU Chrome and FFmpeg (libx264) available, run these from a second terminal. Use `CHROME_BIN` to select a browser.

```sh
pnpm playtest
pnpm playtest:fleet
pnpm playtest:clouds high
pnpm record:showcase --base-url http://127.0.0.1:4173 --plan examples/lofoten.json --out exports/lofoten.mp4
```

The [cloud check](../scripts/playtest-clouds.mjs) freezes a cloud bank and measures frame-to-frame flicker. It then repeats an A350 orbit, revealing the aircraft only on the final frame of the second run. Any lingering wing outline increases the difference between those two frames. The check runs at Balanced and Ultra in a 1440 × 810 viewport with remote map requests blocked.

For GPU timings, select `performance`, `balanced`, `high` (default) or `ultra`. On adapters with timestamp queries the check reports median and p95 time from the end of the opaque scene through the last cloud pass over 64 moving frames per weather preset. Composite and bloom run afterwards. Use the same device and quality setting when comparing builds.

## Camera plans

Start with the [Vesper flight](../examples/vesper.json), [An-225 ferry flight](../examples/an225-buran.json), [C-17 relief flight](../examples/c17-airdrop.json), [Lofoten’s coastal orbit](../examples/lofoten.json), [Grand Prismatic Spring in daylight](../examples/yellowstone.json) or [Manhattan’s skyline](../examples/manhattan.json). See `pnpm record:showcase --help` for export options and the [plan validator](../scripts/record-showcase/plan.mjs) for cues.

The Vesper plan selects the mount with `setAircraft`, chooses a preset with `setLivery` and `["vesper", "cinder"]`, then calls `setRider` with `["vesper", "pilot"]`. Use `["vesper", "astronaut"]` to fly the plugin rider. Use `["vesper", null]` to leave the saddle empty. Select Kite with `["vesper", "robot"]` or `["a350-1000", "robot"]` on the corresponding vehicle. A cue such as `{"at": 1.5, "call": "wave"}` starts the same greeting as **J**. It takes 1.94 seconds of simulation time. The recording session leaves your saved rider alone. Shot 2 looks over the reins. Shot 3 follows the rider through the wingbeat or frames the dragon’s head when the saddle is empty.

The 21-second Vesper plan uses manual turns during both rider shots. A cue such as `{"at": 5.55, "hold": "D", "duration": 0.91}` holds a control for the given seconds of recorded time. Use A, D, W, S, Q, E, L, Shift+W or Shift+S. Overlapping holds of one key share a single press and release. Switch off autopilot before directing manual flight.

The [vertical flight plan](../examples/vertical-flight.json) starts in Rime. It holds `Shift+S` for the dive and hands off directly to `Shift+W` for the pull-out. Shift stays down through the reversal. The next pass shows the pilot, the view over the reins and the chase camera. A camera cut redraws the new view at zero time before the next recorded frame. Only the recorded frames advance the manoeuvre.

The [chase camera plan](../examples/chase.json) stays in shot 1 for an entire orbit, then moves in on the saddle and head. An `orbit` pair is a left drag in CSS pixels. A `pan` pair is a right drag in fractions of the viewport height. For example, `"pan": [-0.25, 0.1]` slides the image left by a quarter of the height and down by a tenth. Each drag must finish before the next starts. A `zoom` cue can run alongside either one. Set `"easing": "smoothstep"` on a zoom to soften both ends.

Use `triggerAircraftAction` to play the selected aircraft’s action once. The An-225 plan calls it twice. The first press starts Buran’s engines and releases it. The second restores the ferry configuration after the tracking shot. Leave autopilot and `setActionCamera` on to follow a launch, airdrop or fire breath. Set the latter to `false` to frame the action yourself.

Each cut locks the map around the initial ground focus. The [terrain renderer](../src/world/terrain-world.ts) allows that point to move up to 40% of `spanMeters` from the centre. An orbit can reach the limit even in level flight because the focus looks ahead in the camera’s direction. The chase example uses a 28 km map to keep the whole turn in one take. For finer detail, use a smaller span and split the turn into shorter shots. The recorder [checks coverage on every frame](../scripts/record-showcase/flight-capture.mjs) and replaces the output only after a successful encode.

The MP4 contains video only. [Credit any audio you add](third-party.md#sound).
