# Rider fit and motion

The [pilot](../src/riders/pilot.ts) and [astronaut](../src/plugins/builtin/astronaut/rider.ts) share a human skeleton. The vehicle supplies moving contacts, seat motion and a flight sample. A rider with different anatomy can implement [Rider](../src/plugins/sdk/index.ts) directly.

## Pilots and greetings

The four native cockpits start empty. Vesper defaults to the fighter pilot. Select a pilot for each vehicle in the hangar. A cockpit keeps its eye at the original pilot station as the pilot leans and moves. The saddle follows the rider’s head. See the [asset guide](assets.md#vesper-and-riders) to rebuild Kite.

On Vesper, press **J** once to wave. A saddle rider opts in with `canWave`. The [slot](../src/aircraft/riders.ts) puts `greeting.progress` and `greeting.bearingRad` on the pose for the vehicle and rider. Elapsed simulation time drives the gesture. Pausing freezes it and switching the occupant cancels it. The [right wrist](../src/plugins/sdk/wave.ts) follows a free target while the hand opens and rocks, then meets the current grip position as the fingers close. The left hand stays on its control. Vesper turns the neck and yields the right rein. This gesture is local to the active vehicle.

## Character voices

The local player's optional `Profile.voiceId` follows them across outfits, activities and aircraft. The [voice registry](../src/config/character-voices.ts) resolves an omitted or unrecognised saved ID to the original athlete. Choose a stable ID when assigning a voice to a new character. Leave the field unset to use the default.

To add a performance, register the file in [RECORDINGS](../src/config/audio-profiles.ts), credit it in [audio-credits.txt](../public/assets/audio/audio-credits.txt) and add a pack to `characterVoices`. Give each cue its own `[offsetSeconds, durationSeconds, gain]` in that recording. The cue names are shared across voices. The [activity](../src/plugins/builtin/skypark/reactions.ts) chooses when to call, and the [player](../src/plugins/sdk/effort.ts) reads the selected pack on demand. Keep short efforts brief enough to finish before the next cue. Missed cues expire.

## Fitting the rig

1. Start in a neutral standing pose. The [Blender build](../studio/crew/rig.py) uses metres, +Y forward and +Z up. The exported root converts to the host frame, facing −Z with +Y up. The knees are 524 mm above ground, the ankles 107 mm. Size the boots and both gloves before adjusting the seat.
2. Mark the contact on the centreline of the rein inside the palm and under the sole at the ball of the foot. A [two-link solve](../src/plugins/sdk/limb.ts) removes the rotated contact offset and aims the wrist or ankle. It keeps bone lengths constant, clamps unreachable targets to joint limits and uses a preferred bend plane. The hinge plane also orients the kneecap. As the elbow approaches extension the clavicle advances toward the contact before solving the arm. The palm follows the full grip rotation. The forearm takes part of the wrist twist.
3. Set each glove’s [finger angles](../src/plugins/sdk/articulation.ts) against the grip. The [Vesper bridle](../src/plugins/builtin/wyverns/reins.ts) routes a continuous 28 mm leather strap through each fist. The live end runs from the little finger to a guide on the neck and a ring farther forward. The bight hangs between the thumbs. The end folds turn with their rings. The solver estimates the length left over after fitting the hands, then bows four spans to absorb it. The surface carries the same grain and roughness as the saddle. Stitch spacing comes from the rest length. Check the curled fingers against the moving strap, then measure boot tread against the stirrup. When the knee, hip or elbow flexes, intermediate bones support the fabric at the fold.
4. Give the [seat response](../src/plugins/sdk/astride.ts) a hip clearance and a mobility profile. The pelvis absorbs local acceleration before the trunk. The pilot looks into a turn before the shoulders follow, partially levels the helmet and braces before the breath. The pilot’s oxygen hose follows two live end fittings and their tangent guides. Each of the ten spans keeps its rest length. A bounded projection step distributes bending and a delayed lateral offset makes the hose trail a turn. Set `headFreedom` to zero for a [fixed pressure helmet](https://ntrs.nasa.gov/api/citations/20260000043/downloads/NASATM-20260000043_Final.pdf#page=35). The astronaut turns from the waist and the helmet follows the rigid upper torso with the pack.

The motion draws on [rein handling](https://www.usef.org/horse-welfare/getting-to-know-horses), [rider coordination experiments](https://pubmed.ncbi.nlm.nih.gov/35993195/), [pilot head movement](https://pubmed.ncbi.nlm.nih.gov/17571658/) and [analytical spring integration](https://theorangeduck.com/page/spring-roll-call). Flight loads, response times and range of motion are art-directed for a fictional mount. Neither character is a biomechanical or protective equipment simulator.

## Adapting a walker

Use [biped](../src/plugins/sdk/articulation.ts) once in the bind pose, before changing the skeleton. Keep the [joint names](../src/plugins/sdk/biped-joints.ts) and local axes. Its measurements are relative to the pelvis inside `Root`. The elbow and wrist offsets set the limb lengths. The index finger and knuckle line orient the hand for both A and T poses. Call [freeArm](../src/plugins/sdk/deck/arm-cycle.ts) for an unoccupied arm. Use the grip solver while a hand is supporting weight. Refit the contact points if the boots, gloves or harness change. The [cross-rig test](../tests/character-motion.test.ts) checks a full cycle on five models with one arm lengthened.

## Walking measurements

The [deck](../tests/deck-gait.test.ts) and [pool](../tests/board-gait.test.ts) tests compare right-side excursions over one stride. Measure forward wrist displacement relative to the shoulder, the angle between upper arm and forearm, and yaw of the line between the shoulders. Use the midpoint of the two wrist markers when both are present.

| OpenSim trial                                                                                                                         | Time range      | Speed    | Wrist travel | Elbow excursion | Shoulder yaw excursion |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------- | ------------ | --------------- | ---------------------- |
| [Gait2392, subject01_walk1](https://github.com/opensim-org/opensim-models/blob/master/Pipelines/Gait2392_Simbody/subject01_walk1.trc) | 0.6233–1.8567 s | 1.13 m/s | 206 mm       | 18.0°           | 8.8°                   |
| [Moco, example3DWalking](https://github.com/opensim-org/opensim-core/tree/main/OpenSim/Examples/Moco/example3DWalking)                | 0.2705–1.4150 s | 1.24 m/s | 227 mm       | 16.7°           | 10.9°                  |

Reproduce the table with `node scripts/measure-walk.mjs subject01_walk1.trc markers_walk.trc` using the two original TRC files above. The [measurement script](../scripts/measure-walk.mjs) interpolates each right heel strike to the next at 128 phases, excluding the duplicate endpoint. X points forward, Y up and Z right. The table lists peak-to-peak ranges. Marker positions on the skin differ from joint centres.

The [shared arm cycle](../src/plugins/sdk/deck/arm-cycle.ts) uses the mean sine and cosine coefficients of those two strides in degrees. It keeps the first three harmonics for elbow bend and the odd terms for shoulder yaw. Left and right arms run half a cycle apart. The fitted pose restores the resting bend and scales the motion for the rig. Step length follows speed, and distance travelled drives phase.

At 1.13 and 1.24 m/s the two fitted swimmers each measured 213 and 226 mm of wrist travel, 17.3° of elbow excursion and 9.4° and 9.8° of shoulder yaw over 120 poses per stride. A separate test walks the skinned feet from the lift to the platform edge, including the stop and arm raise. The free arm cycle is shared by deck walking, the jump approach and poolside walking.

For walking, the pool tests sample right knee flexion at 10%, 50%, 65% and 75% of a stride. Rounded targets (19°, 9°, 55° and 70°) come from [Gait2392 joint angles](https://github.com/opensim-org/opensim-models/blob/master/Pipelines/Gait2392_Simbody/subject01_walk1_ik.mot) and [Moco coordinates](https://github.com/opensim-org/opensim-core/blob/main/OpenSim/Examples/Moco/example3DWalking/coordinates.sto). Flexion is positive here. Convert the Moco angles from radians and use the equivalent phase of the next stride for samples preceding the start of the file.

## Running measurements

The [running reference](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979434/) includes treadmill running at several speeds. We used [HamnerOpt, subject 01](https://github.com/FxnlBiomechLab/twsa-optimization-for-rra/tree/954e71af4deed7cababdbcbd7978797fb9c07f01/HamnerOpt/subject01), trials 1 and 2 in each of `Run_30002` and `Run_40002`. This is a small calibration sample from one runner. Run `node scripts/measure-run.mjs path/to/HamnerOpt/subject01` with the original directory structure.

The [script](../scripts/measure-run.mjs) aligns the right leg to the first vertical force above 30 N, interpolates IK angles at 120 phases and averages two strides per speed. A stride lasted 712 ms at 3 m/s and 682 ms at 4 m/s. The right foot stayed down for 38% and 35% of the cycle respectively. [Step length](../src/plugins/sdk/deck/step-length.ts) and [leg motion](../src/plugins/sdk/deck/running.ts) use those timings. The arm cycle blends in the first three harmonics of elbow flexion and two of upper arm flexion, averaged over all four strides. The shoulder and forearm offsets account for the rig and equipment.

The deck and pool tests compare the right knee and elbow against the [20 samples per speed](../tests/crew-measurements.ts) at 5% intervals. Limits on RMS error are 6° at the knee and 4° at the elbow. The tests also check the timing of the lowest pelvis position and sample the distance from hand joints to torso, thigh and equipment vertices. Sampled distances cannot rule out every collision between surfaces.

## Front crawl

[Andersen et al.](https://pubmed.ncbi.nlm.nih.gov/31567840/) measured 13 front crawl swimmers. At 400 m pace and sprint pace respectively, the mean shoulder ranges were 101.6° and 97.7°, hip ranges were 49.9° and 36.8°, and relative torso twist ranged over 61.3° and 78.1°. The corresponding rates were 0.70 and 0.95 full stroke cycles per second.

[Swim stroke](../src/plugins/sdk/pool/swim-stroke.ts) approximates shoulder and hip roll with two sinusoids. For shoulder, hip and twist ranges S, H and T, the fitted hip lag is `acos((S² + H² − T²) / (2 S H))`. Shoulder lead is an animation choice. [Swim cycle](../src/plugins/sdk/pool/swim-cycle.ts) applies the measured rates at the game's two crawl speeds, preserving travel speed and steering. The [swim test](../tests/swim-avatar.test.ts) measures the shoulder and hip lines on the posed rig at 120 phases per cycle. This checks a fit to published group averages. The individual swimmers' joint trajectories, wrist paths, breathing and kick mechanics were not captured here.

## Activity coverage

Walk and run calibration applies to locomotion on foot. The arm cycle also contributes to the jump approach before takeoff. The swing harness, bungee, trampoline, diving entries, breaststroke, butterfly, wingsuit and parachute controls use activity-specific poses, contact constraints and simulation. These activities have no equivalent trial match here.

## Reversing pitch

During a dive the rider bends at the hips and feeds both reins forward. The head tracks the horizon within a soft extension limit that leaves room for the mask hose. A pull-out loads the pelvis first. The chest follows, the elbows bend and the reins come back. Measured pitch rate drives anticipation while change in vertical speed supplies the transient load. The pressure helmet moves with the torso. The core pilot's cockpit fit reduces torso travel and brings the knees in line with the pedals.

## Lighting

The [offline prepass](../studio/_shared/transfer.py) stores local visibility and a single diffuse bounce under a unit sky. It casts 48 cosine-weighted rays per vertex in the neutral pose. `TEXCOORD_1` carries visibility and the square root of red return. `TEXCOORD_2` carries the square roots of green and blue. The [runtime material](../src/plugins/sdk/surface.ts) scales this return by the current diffuse irradiance. Specular reflection stays separate. This is a short-range approximation. It cannot track a newly closed elbow or a hand moving near another object. The live shadow map and sky supply moving shadows and reflections.

The optional `skyFill` in [surface](../src/plugins/sdk/surface.ts) lifts the existing indirect diffuse term in shade. Local visibility and pigment still modulate it. Direct highlights and visor reflections stay separate. [Vesper](../src/plugins/builtin/wyverns/scales.ts) varies the response with solar elevation and membrane thickness. This approximates broad reflected light and does not measure snow cover beneath the vehicle.

## Checks

Run `pnpm exec vitest run tests/rider-rig.test.ts tests/plugin-flight.test.ts`. These tests decode the release GLBs, exercise joint limits, measure contacts, check pause and replay the same manoeuvre at 30, 60 and 120 Hz. In shot 2, look down and to either side. The hands and reins should stay visible when looking ahead. Compare shot 3 from both sides in flight. Check the mount in the hangar before the first simulation step. Change riders during a turn and check that clearing the saddle restores the head portrait.

- [Helmet and oxygen fittings](https://www.ima-usa.com/products/original-u-s-usaf-air-force-flying-helmet-type-hgu-55-p-with-visor-and-oxygen-mask), [mask in flight](https://www.torch.aetc.af.mil/News/Features/Display/Article/365461/fly-like-an-eagle-yankin-and-bankin-a-photojournalist-gets-the-ride-of-his-life/) and [anti-G garment](https://www.luke.af.mil/News/Article-Display/Article/358586/new-g-suit-comes-to-luke/).
- [NASA suit components](https://www.nasa.gov/centers-and-facilities/johnson/spacewalk-spacesuit-basics/), [EMU reference](https://science.nasa.gov/3d-resources/extravehicular-mobility-unit/) and [visor reflection](https://commons.wikimedia.org/wiki/File%3AISS-56_EVA-1_%28g%29_Ricky_Arnold_space-selfie.jpg).
- [Preferred joint angles](https://dev.epicgames.com/documentation/unreal-engine/control-rig-fullbody-ik-in-unreal-engine?lang=en-US) and [baked and live lighting in Afterlight](https://developers.openai.com/blog/building-afterlight-with-astra).
