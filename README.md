<h1 align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/tailfin-still.webp">
    <source type="image/avif" srcset="docs/media/tailfin.avif">
    <img src="docs/media/tailfin.webp" width="100%" alt="Tailfin · Suncrown above the clouds, a wingsuit jump, an A350 over the Alps and Moonwake in orbit">
  </picture>
</h1>

<p align="center">
  <strong><a href="https://tailfin.felixpy.com/#download">Download</a></strong>
  · <a href="https://tailfin.felixpy.com/#sky-parks">Sky parks</a>
  · <a href="#first-flight">Setup</a>
  · <a href="README.zh-CN.md">简体中文</a>
</p>

**Fly an entire sky park.** Pilot Suncrown, a ring 3.2 km across, over the Swiss Alps. Then jump from the deck in a wingsuit.

Tailfin is an open-source flight simulator built with Three.js and WebGPU. It runs locally in your browser. Pilot an A350 over Manhattan, ride a wyvern through the clouds or take a 45-second elevator ride to **Moonwake**, 380 km above Earth.

<p align="center">
  <a href="https://tailfin.felixpy.com/#wingsuit"><img src="website/photos/wingsuit-small.webp" width="32%" alt="Bank in a wingsuit after jumping from Suncrown"></a>
  <a href="https://tailfin.felixpy.com/#pool"><img src="website/photos/pool-small.webp" width="32%" alt="Look through the glass floor beside Cloudspan’s pool"></a>
  <a href="https://tailfin.felixpy.com/#moonwake"><img src="website/photos/moonwake-small.webp" width="32%" alt="See the curve of Earth from Moonwake’s orbit"></a>
</p>

<p align="center">
  <a href="https://github.com/felixpy/tailfin/actions/workflows/ci.yml"><img alt="CI" height="20" src="https://img.shields.io/github/actions/workflow/status/felixpy/tailfin/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white"></a>
  <a href="docs/architecture.md"><img alt="WebGPU · Three.js" src="https://img.shields.io/badge/WebGPU-Three.js-267494?logo=threedotjs" height="20"></a>
  <a href="tsconfig.json"><img alt="TypeScript · strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" height="20"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/felixpy/tailfin?label=License&color=536a7c" height="20"></a>
  <a href="https://github.com/felixpy/tailfin/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/felixpy/tailfin?style=flat&label=Stars&logo=github&color=c08532" height="20"></a>
</p>

## First flight

### Desktop

[Download Tailfin](https://tailfin.felixpy.com/#download) for Windows x64 or macOS (Apple silicon or Intel). Tailfin supports 13 languages. You need WebGPU, hardware acceleration and internet access for maps. No Git or Node.js required.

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

> **Please don’t host Tailfin publicly with the default settings.** Some map data and place searches rely on free public services. Traffic from multiple players can strain providers’ servers and bandwidth, exceed [usage limits](docs/third-party.md) and disrupt service for others.

## Destinations

Pick one of **322 destinations**, change the light and weather, and photograph the view from seven camera angles. With the development server running, select a photo to fly over **Lofoten**, **Yellowstone** or **Manhattan**.

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="Fly the coast of Lofoten, Norway"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="Fly over Grand Prismatic Spring, Yellowstone"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="Fly over Lower Manhattan, New York"></a>
</p>

Choose **Esc → Flyby → Share** to send a friend your view. They can paste the entire message, including `#Tailfin`, into **Flyby → Import**, check the preview and select **Fly here**. [See what travels with a flight](docs/sharing.md).

## Controls

You start on autopilot over the Jungfrau. Use **W / S** to pitch up or down, **A / D** to roll, **= / -** to adjust throttle and **P** to toggle autopilot.

Select **Esc → Hangar → Sky parks → Suncrown** and press **F** to try wingsuit flying or [other activities](docs/skypark.md).

**Esc → Settings → Flight → Shortcuts** shows the keyboard, mouse and gamepad controls for your aircraft or activity. [Flight reference](docs/flight.md#controls)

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

For recreation only. Terrain, weather and instruments are approximations. Never use Tailfin for real navigation or flight training.
