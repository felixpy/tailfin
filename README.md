<h1 align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/tailfin-still.webp">
    <source type="image/avif" srcset="docs/media/tailfin.avif">
    <img src="docs/media/tailfin.webp" width="100%" alt="Tailfin · A world flight simulator for the browser">
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/felixpy/tailfin/actions/workflows/ci.yml"><img alt="CI" height="20" src="https://img.shields.io/github/actions/workflow/status/felixpy/tailfin/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white"></a>
  <a href="docs/architecture.md"><img alt="WebGPU · Three.js" src="https://img.shields.io/badge/WebGPU-Three.js-267494?logo=threedotjs" height="20"></a>
  <a href="tsconfig.json"><img alt="TypeScript · strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" height="20"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/felixpy/tailfin?label=License&color=536a7c" height="20"></a>
  <a href="https://github.com/felixpy/tailfin/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/felixpy/tailfin?style=flat&label=Stars&logo=github&color=c08532" height="20"></a>
</p>

<p align="center">
  <strong>🇺🇸&nbsp; English</strong>
  &nbsp; · &nbsp;
  <a href="README.zh-CN.md">🇨🇳&nbsp; 简体中文</a>
</p>

**Tailfin is an open-source flight simulator built with Three.js and WebGPU. It runs locally in your browser.** Follow a ridge in the Swiss Alps, circle a hot spring in Yellowstone or watch Manhattan light up at dusk. Explore 322 destinations, change the weather and take photographs from seven camera views.

Tailfin is built for sightseeing and aerial photography, with assisted controls that make it easy to get started. It isn't suitable for flight training.

## First flight

### Desktop

[Download Tailfin](https://tailfin.felixpy.com/#download) for Windows x64 or macOS (Apple silicon or Intel). You need WebGPU, hardware acceleration and internet access for maps. No Git or Node.js required.

The [launcher](docs/releases.md#startup-and-shutdown) tries Chrome, Edge, Safari (Mac only) and Firefox in order. If none opens, it tries your default browser.

Windows builds are unsigned and Mac builds lack notarization. See [installation and updates](docs/releases.md#installation) for verification, system prompts and release notes.

### From source with an AI agent

Paste this into Codex, Claude Code, or another AI coding agent.

```text
Install any missing prerequisites for https://github.com/felixpy/tailfin, run it locally and open the game in a desktop browser with WebGPU enabled.
```

### From source by hand

You'll need [Git](https://git-scm.com/install/), [Node.js](https://nodejs.org/en/download) (24 recommended, or 22.22+) and [pnpm](https://pnpm.io/installation). We recommend [fnm](https://github.com/Schniz/fnm) for managing Node.js versions.

Run these commands in Command Prompt on Windows or in a terminal on macOS or Linux.

```sh
git clone https://github.com/felixpy/tailfin.git
cd tailfin
pnpm install
pnpm dev
```

Leave the terminal running. Open the address it prints (usually [localhost:5173](http://localhost:5173/)) in Chrome, Edge, Safari on Mac or Firefox with WebGPU and hardware acceleration enabled. Aircraft and sounds are included. Maps stream over the internet as you fly.

Autopilot is already flying over the Jungfrau. Press <kbd>2</kbd> to enter the flight deck, drag to look around, then press <kbd>K</kbd> or D-pad up to take your first photograph.

Press <kbd>Esc</kbd> to open the flight menu. The globe switches between 13 interface languages. Open **Settings** for flight controls, weather and time, audio or graphics. Under **Graphics**, leave quality on automatic or pick a preset.

> **Please don’t host Tailfin publicly with the default settings.** Some map data and place searches rely on free public services. Traffic from multiple players can strain providers’ servers and bandwidth, exceed [usage limits](docs/third-party.md) and disrupt service for others.

## Destinations

With the local server running, select a photograph to fly over **Lofoten**, **Yellowstone** or **Manhattan**.

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="Fly the coast of Lofoten, Norway"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="Fly over Grand Prismatic Spring, Yellowstone"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="Fly over Lower Manhattan, New York"></a>
</p>

Choose **Esc → Flyby → Share** to send a friend your view. They can paste the entire message, including `#Tailfin`, into **Flyby → Import**, check the preview and select **Fly here**. [See what travels with a flight](docs/sharing.md).

## Controls

**Sky parks** · Choose **Cloudspan**, **Suncrown** or **Deepneedle** in **Esc → Hangar → Sky parks**. Press **F** or select **Activities**, then choose a preview and start. **F** performs the current action. **B** backs out of an interaction or reopens the activity list. Activities start in third person. Press **Z** to switch views. Cloudspan and Suncrown each offer seven activities. Deepneedle adds an eighth, a panoramic gallery around the tower.

**Explore the hull** · In free flight, press **1** on any sky park. Double-click the hull to move in, then double-click a window or a deck fitting. Drag to orbit, right-drag to pan and scroll to zoom. Press **1** to return to the wide shot, or reselect **1 Chase** in **Settings → Flight → Camera**. Photos and Flyby links keep the point you picked.

**Activities** · Use **← / →** or the shoulder buttons **LB / RB** (**L1 / R1**). On a touchscreen, tap the left or right half of the timing bar. The filled key travels along the arc. Press when its pointer reaches gold for **Perfect** or blue for **Good**. Read the keys coming from the left. Each shows what to do. A line connects Hold and Release. Steer with **WASD** or the left stick. **F** or **A / ×** interacts. **Space** pauses and resumes.

**Photo mode** · During an activity, press **K** or **D-pad up** to freeze the action. Let the sticks return to centre and release the triggers. Drag or use the right stick to look around. Reframe with **WASD** or the left stick and zoom with the wheel or triggers. Release the shutter and press it again to save. **R** or **Y / △** resets the shot. **U** or **R3** shows or hides the controls. Press **Esc** or **B / ○** to resume.

**Swimming** · Walk into the pool with **WASD**. Hold **C** to dive, release to glide underwater and hold **R** to rise. Keep holding **R** at the edge to climb out. Press **Space** to pause or resume. **Shift** speeds you up. Change stroke with **X** on the keyboard or **Y / △** on a gamepad. Use **LT / L2** to dive and **RT / R2** to rise. At a pool lounger, **F** reclines or stands you back up.

**Jumping** · Choose **Wingsuit** or **Freefall**. While on deck, pause to choose an exit or jump type. Walk with **WASD**. Press **F** to jump or sprint straight off the edge with **Shift + W**. Once airborne, press **T** on the keyboard or **X / □** on a gamepad to toggle the smoke trails, even under canopy. Press **F** to deploy the canopy early. It opens automatically at 1,000 m above ground. At 200 m, check the report and press **F** to return.

**Trampoline and swing** · On the trampoline, press **F** to jump. Leave the stick centred for a wall run. Follow the beat for flips and twists, or press **C** to settle. On the swing, press **F** to grab the bar and launch. Work up to a standing balance and catch the bar on the way down. Lose your grip and the jump continues in freefall. In either activity, press **F** to return to the deck before a fall.

**Orbit** · Choose **Moonwake** in **Hangar → Spacecraft**. Press **3** to see the bow probe and capture collar. Press **F** to choose one of three activities. Visit the observation quarters, explore the 10 m platform or ride the space elevator. At the lip, choose a dive with **X** on the keyboard or **Y / △** on a gamepad. Jump with **F** or **A / ×**. Use **1–8** for platform views. Swim away after surfacing or press **F** to retry. The elevator takes you home to your quarters in either direction. See the [activity controls and visual references](docs/skypark.md).

**Character and wardrobe** · View Ronan Vale and edit your call sign in **Esc → Character**. Open **Wardrobe** to inspect and recolour your skydiving and swimming kits. **Flight log** saves jump distances, activity records and [12 milestones](docs/skypark.md#achievements) locally.

**Air encounters** · Open **Settings → Flight → Air encounters** to choose Off, Rare, Normal or Frequent. Normal is the default. Other aircraft can cross your path or fly alongside before peeling away. Traffic is simulated locally. The [formation example](docs/recording.md#formation-flights) shows how to direct several groups for a recording.

**Flight model** · You start in the air with terrain protection. Landing gear animations don't affect handling. Tailfin doesn't simulate takeoffs, landings, crashes or spins.

**Assisted** · All four planes start with limits on pitch and bank by default. Extending the flaps lowers the minimum and maximum speeds. Release the controls to level out, or turn off **Auto-level** in **Flight** to hold your attitude.

**[Advanced](docs/flight.md#advanced-handling)** · Select this mode in **Flight → Handling** and disengage autopilot with <kbd>P</kbd>. You control roll rate, angle of attack and throttle. Press <kbd>H</kbd> to see throttle position (**THR**). The wings stay banked when you let go. Pulling back too hard can stall the plane.

**Altitude** · Set a target in **Flight**. In Advanced, only autopilot follows that target. Each aircraft has its own [cruise altitude and ceiling](docs/flight.md). You can fly 15% above the selector limit on the four planes by taking manual control. Reset returns to the current vehicle’s cruise altitude.

In **Hangar → Livery studio**, rotate the aircraft to preview each paint scheme. Each aircraft remembers its own finish. On all ten [A350-1000](docs/assets.md#a350-1000-visual-references) schemes you can enter GitHub and X handles and choose which to show. Four also let you set your airline name. The other six keep their original names and emblems. On the C-17, the tail emblem also appears on the parachutes. Custom names use the first and last initials, or the first two characters of a single word.

**Touch flight** · Pull the left stick down to raise the nose, push up to lower it, or drag sideways to roll. Hold the right slider up or down to increase or decrease throttle. Release to stop adjusting. Drag elsewhere to look around.

Tap for small corrections. Hold <kbd>L</kbd> to level the wings. In Advanced, you still control pitch.

| Flight controls              | Keyboard & mouse                                      | Gamepad (Xbox / PlayStation)                                |
| ---------------------------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| Pitch up / down              | <kbd>W</kbd> <kbd>S</kbd> / <kbd>↑</kbd> <kbd>↓</kbd> | <kbd>LS</kbd> <kbd>↓</kbd> <kbd>↑</kbd>                     |
| Rapid climb / dive           | <kbd>⇧</kbd> <kbd>W</kbd> / <kbd>⇧</kbd> <kbd>S</kbd> | —                                                           |
| Roll left / right            | <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | <kbd>LS</kbd> <kbd>←</kbd> <kbd>→</kbd>                     |
| Yaw left / right             | <kbd>Q</kbd> <kbd>E</kbd>                             | <kbd>LB RB</kbd> / <kbd>L1 R1</kbd> or <kbd>D-pad ← →</kbd> |
| Increase / decrease throttle | <kbd>=</kbd> <kbd>-</kbd>                             | <kbd>RT LT</kbd> / <kbd>R2 L2</kbd>                         |
| Level aircraft               | <kbd>L</kbd>                                          | —                                                           |
| Autopilot                    | <kbd>P</kbd>                                          | <kbd>A</kbd> / <kbd>×</kbd>                                 |
| Landing gear                 | <kbd>G</kbd>                                          | <kbd>X</kbd> / <kbd>□</kbd>                                 |
| Flaps                        | <kbd>X</kbd>                                          | <kbd>B</kbd> / <kbd>○</kbd>                                 |
| Aircraft-specific action     | <kbd>F</kbd>                                          | <kbd>D-pad</kbd> <kbd>↓</kbd>                               |
| Wave on Vesper               | <kbd>J</kbd>                                          | —                                                           |
| Change view                  | <kbd>1–7</kbd>                                        | <kbd>Y</kbd> / <kbd>△</kbd>                                 |
| Photograph                   | <kbd>K</kbd>                                          | <kbd>D-pad</kbd> <kbd>↑</kbd>                               |
| Look around                  | <kbd>Drag</kbd>                                       | <kbd>RS</kbd>                                               |
| Reset                        | <kbd>R</kbd>                                          | —                                                           |

Hold <kbd>Shift</kbd> with <kbd>W</kbd> to pull up quickly or <kbd>S</kbd> to dive. Keep steering with <kbd>A</kbd> and <kbd>D</kbd>. In Assisted, each aircraft retains its own pitch limits. Try the [vertical flight plan](examples/vertical-flight.json).

Pull the left stick (LS) back to raise the nose. Push it forward to lower the nose. Use the right stick (RS) to look around. On fixed-gear planes, <kbd>G</kbd> or **X / □** also cycles the flaps. Use D-pad up or down on its own. Diagonal presses control yaw.

Open **Esc → Settings → Flight** for the current aircraft’s action and **Shortcuts**. Press <kbd>F</kbd> or D-pad down to trigger the action. On a sky park or Moonwake, this opens **Activities**. In the activity list or an activity’s pause menu, use the D-pad to move and **A / ×** to confirm. During an activity, <kbd>F</kbd>, D-pad down or **A / ×** performs the action shown on screen.

The four planes start with an empty cockpit. Choose **Pilot** in the **Hangar** to seat Kite or the fighter pilot. Each plane remembers your choice independently of its livery. On Vesper, press <kbd>J</kbd> in view <kbd>3</kbd> to see the rider turn and wave.

- **SR22T G7** demonstrates its whole-aircraft parachute. Press <kbd>F</kbd> again at any point to resume the flight.
- **A350-1000** takes you from a passenger window to the wingtip. Press <kbd>F</kbd> again to end the shot early.
- **Vesper Wyvern** starts at full power and cruises at 488 kt (904 km/h). In **Hangar → Mounts**, use **Rider** to choose the fighter pilot (default), Kite, astronaut or an empty saddle. **Livery** selects Cinder, Rime or Verdigris independently. Press <kbd>2</kbd> to ride, <kbd>3</kbd> for a portrait of the rider or dragon and <kbd>4</kbd> to fly alongside. Hold <kbd>−</kbd> to slow into a glide, <kbd>=</kbd> to accelerate and press <kbd>F</kbd> to breathe fire. Vesper and the astronaut ship as [separate plugins](docs/plugins.md).
- **An-225 Mriya** carries Buran on its back. Press once to ignite its engines on the carrier. Buran separates, clears the tail and pitches up toward 100 km while you keep flying the An-225. Once the tracking shot ends, press again to restore Buran without restarting the flight. The [ferry configuration](docs/assets.md#an-225-and-buran-visual-references) is historical. The air launch is fictional.
- **C-17** drops twelve relief bundles. The loads keep falling after the shot. Once out of view, they clear beyond 12 km from the aircraft or after 30 seconds on the ground. The cockpit displays beside the autopilot panel show the door, ramp and bundles left on board.

On autopilot, the camera follows Buran or the cargo drop and returns to your view. Press <kbd>Space</kbd> to pause, then drag or zoom to frame a photo. Press <kbd>Space</kbd> again to resume. Changing the view ends the tracking shot. For a fixed camera, turn off **Follow actions** in **Settings → Flight**.

- **Camera** · <kbd>1</kbd>–<kbd>5</kbd> aircraft views, <kbd>6</kbd> landmark lens, <kbd>7</kbd> landmark chase. Drag to look around and scroll to zoom. In view <kbd>1</kbd>, drag to orbit above, below or all the way around the aircraft. Right-drag to pan. Release to hold the framing and press <kbd>1</kbd> again to return to the chase view.
- **Conditions** · In flight, <kbd>M</kbd> changes weather and <kbd>T</kbd> changes time. **Settings → Weather & time** lets you soften lightning flashes.
- **Sound** · Click or press a key to hear the engines. Press <kbd>I</kbd> for music or a live station.
- **Display** · <kbd>U</kbd> hides or restores the interface and HUD. <kbd>H</kbd> toggles flight data, <kbd>O</kbd> toggles full screen and <kbd>Space</kbd> pauses flight.

## Photography

In flight, press <kbd>K</kbd> or D-pad up once to save a clean photo straight to **Album**. During an activity, the first press freezes the scene. Release and press again to save. In a storm, <kbd>Shift</kbd> + <kbd>K</kbd> arms or cancels the lightning shutter.

Open **Album** to revisit a view, download originals or make a four-photo collage. **Esc → Local storage** shows estimated sizes and lets you clear map tiles independently. Export photos before clearing browser data.

To recreate a shot, try a [camera plan](docs/recording.md#camera-plans). Each example sets the aircraft, light and camera movement. The recorder checks map coverage before saving each frame.

## Contributing

[Share a flyby](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml) with a photograph and a flight code, [report a bug](https://github.com/felixpy/tailfin/issues/new?template=bug.yml) or [suggest a feature](https://github.com/felixpy/tailfin/issues/new?template=idea.yml).

Read the [contribution guide](CONTRIBUTING.md), see how to [add aircraft and activities](docs/architecture.md) or [build a model](docs/assets.md).

Please follow the [code of conduct](CODE_OF_CONDUCT.md) and [report security issues privately](SECURITY.md).

## Contributors

Thank you to everyone who builds, tests and translates Tailfin.

[![View Tailfin contributors on GitHub](https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/contributors.svg)](https://github.com/felixpy/tailfin/graphs/contributors)

## Star History

<a href="https://www.star-history.com/?repos=felixpy%2Ftailfin">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=felixpy/tailfin&type=date&theme=dark&legend=top-left">
    <img src="https://api.star-history.com/chart?repos=felixpy/tailfin&type=date&legend=top-left" alt="GitHub stars over time for Tailfin" width="100%">
  </picture>
</a>

## Credits and license

Created by [Felix Yang](https://github.com/felixpy) · [𝕏 @gofelixpy](https://x.com/gofelixpy) · [MIT license](LICENSE) · [Changelog](CHANGELOG.md)

Map data from OpenFreeMap, © OpenMapTiles and [©&nbsp;OpenStreetMap&nbsp;contributors](https://www.openstreetmap.org/copyright). Imagery © Esri and its providers, EOX. Terrain Tiles on AWS. Night lights from NASA GIBS. See [data and audio credits](docs/third-party.md).

For recreation only. Terrain, weather and instruments are approximations. Never use Tailfin for real navigation.
