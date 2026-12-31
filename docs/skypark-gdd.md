# Skypark game design

**A line worth flying twice.** Players leave a moving observation deck, read a short-lived opportunity in the scenery, commit to a physical manoeuvre and decide when to bank the run. Each visit should offer something to try within a few seconds, something to improve on a second pass and a distinct mastery goal. Sightseeing remains playable with all guidance hidden.

## Rhythm

1. **Prepare.** One input and its current verb appear at the point of use. The jump deck offers a running start or a step off the edge. Pause to choose an exit and a suit. Changing a camera never performs a trick.
2. **Try a line.** Offer a single reachable move. Show the actual keyboard or controller binding. Do not teach a second action during a takeoff, a canopy opening, a loading cut or a menu.
3. **Read the result.** Credit the completed motion. Show its name, points and any chain multiplier briefly, then yield the view. Full instruments and the pause screen can recall the score. Repeating one input cannot build a chain.
4. **Choose.** Try a different move, respond to the next phase or end the run. Personal records are per activity. An observation walk never competes with a skydive.

### Timing and difficulty

One filled key marks the current beat. Upcoming keys slide in from the left with their actions visible. Connect each hold to its release. Keep the queue moving on the simulation clock, even during a double tap or a late input. The pointer crosses the whole scoring window at constant speed. Gold and blue show the same Perfect and Good intervals the game judges. The first contact sets the timing for a double tap or a two-handed catch. Allow 300 ms to tap again or 140 ms to close the second hand.

Start with an approachable move. In flight, plan the first target 2.2 seconds ahead, then allow at least 1.55 seconds for advanced sequences. Preview the entire dive on the platform. Predict the next wall routine during descent and refine its timing on contact and lift-off. Vary the key order and spacing in later phrases, preserving the final contact with the swing, trampoline or flight manoeuvre. After six consecutive successes, mix advanced routines. A missed sequence breaks the chain and lowers the difficulty. A dive follows the selected form and the diver’s actual rotation.

## Activities

| Activity            | What the player reads and does                                                                                                                                 | Mastery test                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Wingsuit            | Use the horizon to carve one arc, reverse into the opposite arc, then trade height for speed and pull out. A roll costs lift. Fly the canopy after deployment. | Link opposite banks and recover from a dive in one flight. |
| Freefall            | Roll after clearing the ship. Stabilise, manage the remaining height and pull by hand. The automatic canopy remains available.                                 | Complete a roll and deploy manually on the same descent.   |
| Canyon swing        | Build momentum, mount the bar and catch it with both hands on the downswing. Losing your grip starts a skydive.                                                | Stand on the bar and complete the catch.                   |
| Skybound trampoline | Use the wall rebound, add a completed aerial trick and choose a controlled stop. A cancelled rotation earns nothing.                                           | Mix wall contact with an aerial figure.                    |
| Sky pool            | Swim 3 m continuously per stroke. Descend to 1.1 m with a held input and surface to within 25 cm for a bonus.                                                  | Swim in all three strokes.                                 |
| 10 m platform       | Choose one of six forms. Time the fold, turns and opening, then trim the entry. Difficulty multiplies execution by 1.0 to 2.0.                                 | Earn at least 85/100 before difficulty.                    |
| Promenade           | Walk the curved gallery and pause at its overlooks. View shortcuts frame a stop without adding walking distance.                                               | Walk the route and find two overlooks.                     |
| Private quarters    | Reach the window, study the view with the scope and visit the transfer gallery.                                                                                | Use the scope and explore the gallery.                     |
| Space elevator      | While travelling, alternate the panoramic window, journey display and docking window. Allow time to observe each one.                                          | Observe all three and dock.                                |

## Settlement and replay

- A run starts on meaningful play. Browsing equipment or opening a menu never starts a second run. Only positive simulation time advances timing windows.
- **Finish & save** in pause banks the current attempt immediately. Retain earned points, moves, elapsed time and relevant measurements. Clearly distinguish an early exit from a completed descent. Early exits never add a landing, a deployment, a distance record or a station visit.
- Exploration stays available around each attempt. On the 10 m platform, walking, riding the lift and swimming carry no dive time, points or distance. Start the attempt on takeoff. After the result, offer an immediate retry or let movement continue in the water.
- A normal finish banks once. Direct returns and changes of activity preserve the outgoing attempt. Restarting the same activity deliberately starts fresh. A completed attempt can be reviewed without writing it twice.
- Each activity has a best score, an earned mastery date and recent attempts on this device. If persistence is blocked, indicate that records are available only for this tab.
- Keep existing distance, entry, speed and visit records. No background write per frame and no progress from clean captures.

## Playtest criteria

- Make the first pass without input and the second with a deliberate line. The latter should score higher and identify which move made the difference.
- Repeat at different frame rates. Pause inside a timed move. Verify the same result, no phantom time, no score from changing views and no new credit from a held trick key.
- End before opening, during canopy flight, during a rebound and during transfer. Reopen the log and reload. Verify one entry per attempt, legible end reasons and unchanged completion records.
- Check a bright deck, cloud, water and dark interiors at desktop and narrow widths. A player can read the active verb without an always-on help bar.

The [gameplay rules](../src/gameplay/challenges) own scoring weights, timings and mastery conditions. The [player guide](skypark.md) covers controls and destinations.
