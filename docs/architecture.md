# Architecture

[FlightDeck](../src/app/FlightDeck.tsx) translates a pilot’s choices into [commands](../src/contracts.ts). [createFlight](../src/app/create-flight.ts) owns one viewport and one simulation clock. An interactive frame and a [recorded frame](recording.md) use the same update path.

## One flight step

1. The [session](../src/gameplay/session.ts) steps every actor. Only the controlled actor receives flight input and advances the current activity. The [director](../src/app/airspace/observer.ts) can move the camera between actors without transferring control. A zero-duration step redraws a paused view.
2. The [motion model](../src/simulation/flight-model.ts) advances in metres and radians. East is +X, up is +Y and north is −Z. The [scene adapter](../src/simulation/flight-dynamics.ts) translates motion into control surfaces, instruments and camera movement.
3. [Terrain](../src/world/streaming/atlas-streamer.ts) recentres the local frame as the aircraft moves. An origin shift preserves the world positions of other actors. A teleport starts a new flight context and ends the activity.
4. Sky, terrain, sound and aircraft share the same conditions. Keep camera motion continuous across a turn. A deliberate cut invalidates the cloud history so the previous view cannot bleed into the next one.

## Choosing an extension point

- **Custom flight or a rider.** The [plugin API](plugins.md) separates motion, rigging, action and rider attachment from the host. See [Vesper](../src/plugins/builtin/wyverns), the [two core pilots](../src/riders) and the [astronaut plugin](../src/plugins/builtin/astronaut).
- **Paint and crew.** [Fleet entries](../src/config/fleet.catalog.ts) declare finishes, marking support and seat availability independently. A native aircraft may use a [paint scheme](../src/config/liveries.catalog.ts) with markings. A vehicle plugin can bind its own swatches to its materials. [Station binding](../src/aircraft/stations.ts) takes place after assembly. A [rider slot](../src/aircraft/riders.ts) shares one gesture clock between vehicle and rider. The rig animates the controls before solving the rider's contacts and sampling the eye. [Cockpit seats](../src/aircraft/cockpit-seat.ts) keep the aircraft’s authored sightline across crew changes.
- **Aircraft variant.** Give it a stable fleet ID and reuse the [assembly and controls](../src/aircraft/registry.ts) when the asset contract matches. A different mesh hierarchy or UV layout calls for a [new adapter](../src/aircraft/runtime.ts). See [registry tests](../tests/vehicle-registry.test.ts).
- **Aircraft action.** Give the [fleet entry](../src/config/fleet.catalog.ts) and its [action](../src/aircraft/runtime.ts) the same ID. The action ID supplies the default command. When the next press has a different effect, return its command from `status()` so the menu and shortcuts reflect the same state. Supply the command and busy labels together in each language. A single keyboard, gamepad or menu press reaches the active aircraft. Advance the action on simulation time, keep detached objects in its world group and reproject them on an origin shift. See the [C-17 sequence](../src/aircraft/models/c17/airdrop.ts) and [pause, clearance and reset tests](../tests/c17-action.test.ts).
- **Flight physics.** Set the [envelope](flight.md) on the vehicle's motion profile. A plugin can use the shared fixed-wing solver, supply separate track and height updates, or integrate the entire motion in one step. The [adapter](../src/simulation/motion-integrator.ts) keeps these paths behind the same [flight model](../src/simulation/flight-model.ts). See the [external driver tests](../tests/integrated-flight.test.ts).
- **Gameplay.** Use an [activity](../src/gameplay/timed-course.ts) to score the current flight. Add a [session actor](../src/gameplay/session.ts) when a second body needs its own position, lifetime or control handoff. See [session tests](../tests/gameplay.test.ts).
- **Places.** Use a [catalog entry](../src/navigation/global-landmarks.catalog.ts) for a new destination. Add a [dedicated model](../src/world/landmarks/landmark-models.ts) when mapped footprints miss a defining part of the skyline.

## Airspace

The [runtime](../src/app/airspace/runtime.ts) joins and retires contacts between simulation steps. The [encounter clock](../src/gameplay/airspace/encounters.ts) runs on simulation time. A provider keeps its timetable in geographic coordinates. Nearby tracks enter the local simulation within 9 km and leave it beyond 12 km. The built-in lanes are synthetic. They require no flight tracking service.

| Air encounters | First opportunity | Typical interval | Maximum nearby AI |
| -------------- | ----------------: | ---------------: | ----------------: |
| Off            |                 — |                — |                 0 |
| Rare           |              36 s |            165 s |                 2 |
| Normal         |              12 s |             84 s |                 4 |
| Frequent       |               3 s |             34 s |                 6 |

The scheduler varies the interval and checks weather, altitude, speed, cooldowns and capacity. A crossing continues on its own heading. An escort intercepts an offset, flies alongside, then breaks away. The [wingman controller](../src/simulation/wingman.ts) samples terrain ahead and predicts horizontal conflicts over six seconds. This is local steering for a game. It cannot guarantee separation in every manoeuvre.

Scripted casts have a separate lifetime and budget. The [formation compiler](../src/gameplay/airspace/formations.ts) resolves parents before their children. A new cast loads offstage, then takes its stations relative to the current player pose. Failed loads leave the previous cast flying. Changing density only clears ambient contacts. Teleporting, changing vehicles and resetting clear both.

## Boundaries

The [fleet](../src/config/fleet.catalog.ts) describes available cameras, sound, paint and dynamics. The [model library](../src/aircraft/model-library.ts) shares immutable geometry and source textures. Each instance owns its materials, rig, crew and effects. A preview holds a separate lease so closing the hangar cannot retire the aircraft in flight.

The [cloud pass](../src/atmosphere/clouds/cloud-raymarch-shader.ts) integrates the bank behind the aircraft so a moving wing never cuts a hole in the next frame’s history. The [composite](../src/atmosphere/clouds/cloud-composite-shader.ts) uses the current surface depth to estimate how much mist lies between the camera and the hull. It identifies nearby aircraft surfaces using a sphere sized to the active model, so detached objects outside that sphere follow ordinary scene depth.

The [weather volume](../src/atmosphere/clouds/cloud-volume.ts) draws on [Cloud Lab’s lighting cache](https://github.com/lovisdotio/cloud-lab/blob/main/engine/bake.glsl) and [scattering model](https://github.com/lovisdotio/cloud-lab/blob/main/engine/trace.glsl). It stores broad lighting in two moving grids. [Cloud motion](../src/atmosphere/clouds/cloud-motion.ts) deforms the sampling coordinates on the simulation clock, keeping the grids reusable. Above a megapixel, the [ray sampler](../src/atmosphere/clouds/cloud-sampling.ts) can cover alternating columns on consecutive frames. Cuts, fast turns, lightning and nearby fog restore full sampling. The contact sensor samples the two largest detail scales. See the [replay checks](recording.md) for wing ghosting and GPU timings.

[Airdrop motion](../src/gameplay/airdrop.ts) integrates the inherited velocity, descent and wind drift in simulation time. Each load can settle at terrain or sea level. Each airborne load can retire beyond 12 km from the aircraft. On landing, the load stays for at least 30 seconds of simulation time. Both paths wait until the entire rig leaves the frame. Released loads share meshes across a pool capped at 24 passes, recycling the oldest at capacity. Opening and collapse use authored cloth poses. The [cockpit cargo page](../src/avionics/transport-displays.ts) reads the same door travel and release times. These are gameplay approximations of a relief flight. The [action camera](../src/camera/airdrop-camera.ts) runs after the normal rig on autopilot. Selecting a view releases it without interrupting the action.

The [An-225 action](../src/aircraft/models/an225/launch.ts) keeps the pilot in the carrier. Its [cycle](../src/gameplay/launch.ts) separates the end of tracking from the lifetime of the orbiter and wake. While on autopilot the carrier briefly climbs without changing the selected altitude. The mounted and detached models share geometry. Both draw from a single pair of exhaust volumes aligned to the active nozzles, including during ignition on the carrier. A [release frame](../src/aircraft/models/an225/trajectory.ts) provides the initial attitude, velocity and the origin for both the orbiter and the trail. The wake fades after 23 seconds. The orbiter continues its climb until it reaches 100 km or the pilot restores the payload. Restoration preserves the flight. Resetting the flight, changing aircraft or teleporting clears the sequence. [Tests](../tests/an225-action.test.ts) step the model through separation, pause, origin shifts and restoration.

The current solver models fixed-wing cruise. A [timed course](../src/gameplay/timed-course.ts) exercises the activity interface through the stage API, outside the flight menu. Ground contact, independent jumpers and other propulsion models would need their own simulation and presentation.

[Flight codes](sharing.md) identify a starting view. Local [preferences, photographs and cached tiles](../src/platform/storage) have separate lifetimes. A missing map tile can be downloaded again. A pilot’s photograph cannot.
