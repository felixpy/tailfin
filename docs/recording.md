# Recording a flight

Start `pnpm build && pnpm preview`. With WebGPU Chrome and FFmpeg (libx264) available, run these from a second terminal. Use `CHROME_BIN` to select a browser.

```sh
pnpm playtest
pnpm playtest:fleet
pnpm playtest:airspace
pnpm playtest:clouds high
pnpm record:showcase --base-url http://127.0.0.1:4173 --plan examples/lofoten.json --out exports/lofoten.mp4
```

The [cloud check](../scripts/playtest-clouds.mjs) freezes a cloud bank and measures frame-to-frame flicker. It then repeats an A350 orbit, revealing the aircraft only on the final frame of the second run. Any lingering wing outline increases the difference between those two frames. The check runs at Balanced and Ultra in a 1440 × 810 viewport with remote map requests blocked.

For GPU timings, select `performance`, `balanced`, `high` (default) or `ultra`. On adapters with timestamp queries the check reports median and p95 time from the end of the opaque scene through the last cloud pass over 64 moving frames per weather preset. Composite and bloom run afterwards. Use the same device and quality setting when comparing builds.

## Camera plans

The [Moonwake plan](../examples/selene.json) records the rotating habitat, the tender and a walk to the window of C-08. Select the spacecraft before setting the location. Its flight envelope supplies the orbital altitude. The capture lock waits for the local day, night and cloud maps, gives incoming satellite tiles up to 3.6 seconds to settle and freezes the orbital atlas for the take.

Start with the [Vesper flight](../examples/vesper.json), [An-225 ferry flight](../examples/an225-buran.json), [C-17 relief flight](../examples/c17-airdrop.json), [Lofoten’s coastal orbit](../examples/lofoten.json), [Grand Prismatic Spring in daylight](../examples/yellowstone.json) or [Manhattan’s skyline](../examples/manhattan.json). See `pnpm record:showcase --help` for export options and the [plan validator](../scripts/record-showcase/plan.mjs) for cues.

The Vesper plan selects the mount with `setAircraft`, chooses a preset with `setLivery` and `["vesper", "cinder"]`, then calls `setRider` with `["vesper", "pilot"]`. Use `["vesper", "astronaut"]` to fly the plugin rider. Use `["vesper", null]` to leave the saddle empty. Select Kite with `["vesper", "robot"]` or `["a350-1000", "robot"]` on the corresponding vehicle. A cue such as `{"at": 1.5, "call": "wave"}` starts the same greeting as **J**. It takes 1.94 seconds of simulation time. The recording session leaves your saved rider alone. Shot 2 looks over the reins. Shot 3 follows the rider through the wingbeat or frames the dragon’s head when the saddle is empty.

The 21-second Vesper plan uses manual turns during both rider shots. A cue such as `{"at": 5.55, "hold": "D", "duration": 0.91}` holds a control for the given seconds of recorded time. Use A, D, W, S, Q, E, L, Shift+W or Shift+S. Overlapping holds of one key share a single press and release. Switch off autopilot before directing manual flight.

The [vertical flight plan](../examples/vertical-flight.json) starts in Rime. It holds `Shift+S` for the dive and hands off directly to `Shift+W` for the pull-out. Shift stays down through the reversal. The next pass shows the pilot, the view over the reins and the chase camera. A camera cut redraws the new view at zero time before the next recorded frame. Only the recorded frames advance the manoeuvre.

The [chase camera plan](../examples/chase.json) stays in shot 1 for an entire orbit, then moves in on the saddle and head. An `orbit` pair is a left drag in CSS pixels. A `pan` pair is a right drag in fractions of the viewport height. For example, `"pan": [-0.25, 0.1]` slides the image left by a quarter of the height and down by a tenth. Each drag must finish before the next starts. A `zoom` cue can run alongside either one. Set `"easing": "smoothstep"` on a zoom to soften both ends.

Use `triggerAircraftAction` to play the selected aircraft’s action once. The An-225 plan calls it twice. The first press starts Buran’s engines and releases it. The second restores the ferry configuration after the tracking shot. Leave autopilot and `setActionCamera` on to follow a launch, airdrop or fire breath. Set the latter to `false` to frame the action yourself.

For atmospheric flights, each cut locks the map around the initial ground focus. The [terrain renderer](../src/world/terrain-world.ts) allows that point to move up to 40% of `spanMeters` from the centre. A camera orbit can reach the limit even in level flight because the focus looks ahead in the camera’s direction. The chase example uses a 28 km map to keep the whole turn in one take. For finer detail, use a smaller span and split the turn into shorter shots. The recorder [checks coverage on every frame](../scripts/record-showcase/flight-capture.mjs) and replaces the output only after a successful encode.

The MP4 contains video only. [Credit any audio you add](third-party.md#sound).

## Formation flights

The [18-second Iceland example](../examples/formation.json) puts three Vespers above five C-17s. It cuts from a group view to the transport cockpit, then follows a wyvern through its dive. Record it from the same preview server.

```sh
pnpm record:showcase --base-url http://127.0.0.1:4173 --plan examples/formation.json --out exports/formation.mp4
```

The recorder starts with ambient traffic off and leaves the pilot’s stored preference alone. Add a `setTraffic` cue with `["high"]` to film generated traffic. A free flight draws a fresh seed when the simulator opens. The recorder starts with seed 0. Use `["high", 42]` to pick a different sequence, or copy `getAirspace().trafficSeed` to repeat one with the same starting point, timing and plugins.

The [daylight encounter](../examples/encounter.json) uses the built-in event scheduler alone. With the stock plugins, a pair of Vespers joins the player over Iceland. No formation or actor commands are needed.

For repeatable blocking, load a cast with `setFormations` after selecting a vehicle and destination. The command waits for all aircraft and riders.

```json
{
  "at": 0,
  "call": "setFormations",
  "args": [
    [
      { "id": "flight", "vehicle": "vesper", "count": 3, "includePlayer": true, "mode": "track" },
      {
        "id": "jets",
        "vehicle": "c-17",
        "count": 5,
        "parent": "flight",
        "offset": [0, -120, 350],
        "mode": "track"
      }
    ]
  ]
}
```

- A group uses the player as its reference unless `parent` names another group. The child tracks that group's lead. Use positive metres for right, up and aft. The pattern defaults to `wedge`. Try `line`, `echelon`, `trail`, `diamond` or a [plugin pattern](plugins.md#add-traffic-and-encounters). Adjust `spacingM` to leave room for the largest wingspan.
- `includePlayer` counts the player in the first slot. Use it once on a matching vehicle. The remaining slots start at `flight/2`. With a separate group, the lead is `jets/1`. Set a default `rider`, `livery` or `behavior` per group and override individual stations in `members`. A member offset replaces the pattern slot.
- `wingman` is the default. Each pilot steers towards a station within the vehicle's capabilities. Use `track` for locked blocking across different cruise speeds. Locked flight can override speed and separation. Allow space around terrain and between groups. Plans accept up to 128 stations across groups. GPU capacity varies with models, materials and cockpit detail.
- `actorCommand` takes an actor ID followed by `depart`, `rejoin`, `orbit`, `climb`, `dive`, `wave` or `trigger`. A manoeuvre releases a locked actor into physical flight. Rejoining steers back towards the station. A wave needs a compatible saddle rider. A trigger needs a ready action.
- Use `watchActor` with `["jets/1", "cockpit"]`, `["flight/2", "chase"]` or `["jets/1", "group"]`. Apply `setCockpitLook` in the cockpit or orbit, pan and zoom in the exterior views. The group camera fits the scripted cast and player. Use `[null]` to return to the player. Use `setFormations` with `[[]]` to clear the cast.

Inspect a running scene with `window.__STAGE__.call('getAirspace')`. Each contact reports its source, pose, mode, range, readiness and approximate camera visibility. The frustum test does not account for clouds, terrain or cockpit pillars. Run `pnpm playtest:airspace` for a Chrome check with screenshots. Set `PREVIEW_BASE_URL` and `TAILFIN_REPORT` to override the local preview URL and output directory.
