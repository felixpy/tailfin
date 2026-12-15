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

**Tailfin is a WebGPU flight simulator for the browser.** Follow a ridge in the Swiss Alps, circle a hot spring in Yellowstone or watch Manhattan light up at dusk. Explore 322 destinations, change the weather and take photographs from seven camera views.

## First flight

Use desktop Chrome with WebGPU and hardware acceleration, Node.js 22.22+ or 24, and pnpm 12.21.0. Aircraft and sounds are included. Maps stream over the internet as you fly.

```sh
git clone https://github.com/felixpy/tailfin.git
cd tailfin
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:5173](http://localhost:5173/). Autopilot is already flying over the Jungfrau. Press <kbd>2</kbd> to enter the flight deck, drag to look around, then press <kbd>K</kbd> to take your first photograph.

Press <kbd>Esc</kbd> to open the flight menu. The globe switches between 13 interface languages. In **Graphics**, leave quality on automatic or pick a fixed preset.

## Destinations

With the local server running, select a photograph to fly over **Lofoten**, **Yellowstone** or **Manhattan**.

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="Fly the coast of Lofoten, Norway"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="Fly over Grand Prismatic Spring, Yellowstone"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="Fly over Lower Manhattan, New York"></a>
</p>

Choose **Esc → Flyby → Share** to send a friend your view. They can paste the entire message, including `#Tailfin`, into **Flyby → Import**, check the preview and select **Fly here**. [See what travels with a flight](docs/sharing.md).

## Controls

In **Aircraft → Livery studio**, rotate the aircraft, choose a paint scheme and edit the airline and social handles. Each aircraft remembers its own finish.

Tap to make small corrections. Hold to keep turning or pitching. When you let go, **Auto-level** returns the aircraft to level flight. Turn it off in **Flight** to hold your attitude.

| Action                        | Keyboard & mouse                                      | Standard gamepad                                        |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| Pitch up / down               | <kbd>W</kbd> <kbd>S</kbd> / <kbd>↑</kbd> <kbd>↓</kbd> | <kbd>LS</kbd> <kbd>↓</kbd> <kbd>↑</kbd>                 |
| Roll left / right             | <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | <kbd>LS</kbd> <kbd>←</kbd> <kbd>→</kbd>                 |
| Yaw left / right              | <kbd>Q</kbd> <kbd>E</kbd>                             | <kbd>LB</kbd> <kbd>RB</kbd> / <kbd>←</kbd> <kbd>→</kbd> |
| Increase / decrease throttle  | <kbd>=</kbd> <kbd>-</kbd>                             | <kbd>RT</kbd> <kbd>LT</kbd>                             |
| Level aircraft                | <kbd>L</kbd>                                          | —                                                       |
| Autopilot                     | <kbd>P</kbd>                                          | <kbd>A</kbd>                                            |
| Landing gear on the A350-1000 | <kbd>G</kbd>                                          | <kbd>X</kbd>                                            |
| Flaps                         | <kbd>X</kbd>                                          | <kbd>B</kbd>                                            |
| Change view                   | <kbd>1–7</kbd>                                        | <kbd>Y</kbd>                                            |
| Look around                   | <kbd>Drag</kbd>                                       | <kbd>RS</kbd>                                           |
| Reset                         | <kbd>R</kbd>                                          | —                                                       |

Pull the left stick (LS) back to raise the nose. Push it forward to lower the nose. Use the right stick (RS) to look around. On fixed-gear aircraft the landing gear shortcuts also cycle the flaps.

- **Camera** · <kbd>1</kbd>–<kbd>5</kbd> aircraft views, <kbd>6</kbd> landmark lens, <kbd>7</kbd> landmark chase. Drag to look around and scroll to zoom.
- **Conditions** · <kbd>M</kbd> changes weather and <kbd>T</kbd> changes time. **Weather & time** lets you soften lightning flashes.
- **Sound** · Click or press a key to hear the engines. Press <kbd>B</kbd> for music or a live station.
- **Display** · <kbd>H</kbd> flight information, <kbd>F</kbd> full screen, <kbd>Space</kbd> pause.

## Photography

Press <kbd>K</kbd> for a clean frame. In a storm, <kbd>Shift</kbd> + <kbd>K</kbd> arms or cancels the lightning shutter. Open **Album** to revisit a view, download originals or make a four-photo collage. **Esc → Local storage** shows estimated sizes and lets you clear map tiles independently. Export photos before clearing browser data.

To recreate a shot, try a [camera plan](docs/recording.md#camera-plans). Each example sets the aircraft, light and camera movement. The recorder checks map coverage before saving each frame.

## Contributing

[Share a flyby](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml) with a photograph and a flight code, [report a bug](https://github.com/felixpy/tailfin/issues/new?template=bug.yml) or [suggest a feature](https://github.com/felixpy/tailfin/issues/new?template=idea.yml).

Read the [contribution guide](CONTRIBUTING.md), see how to [add aircraft and activities](docs/architecture.md) or [build a model](docs/assets.md).

Please follow the [code of conduct](CODE_OF_CONDUCT.md) and [report security issues privately](SECURITY.md).

## Contributors

Thank you to everyone who builds, tests and translates Tailfin. [All contributors](https://github.com/felixpy/tailfin/blob/codex/contributors/README.md) · [GitHub contribution graph](https://github.com/felixpy/tailfin/graphs/contributors).

<!-- contributors:start -->

<a href="https://github.com/felixpy"><img src="https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/avatars/2902215.svg" width="64" height="64" alt="@felixpy" title="@felixpy"></a>
<a href="https://github.com/justinsijbolts"><img src="https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/avatars/39923540.svg" width="64" height="64" alt="@justinsijbolts" title="@justinsijbolts"></a>

<!-- contributors:end -->

## Star History

<a href="https://star-history.dera.page/felixpy/tailfin">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://star-history.dera.page/svg?repos=felixpy/tailfin&type=date&theme=dark&legend=top-left">
    <img src="https://star-history.dera.page/svg?repos=felixpy/tailfin&type=date&legend=top-left" alt="GitHub stars over time for Tailfin" width="100%">
  </picture>
</a>

## Credits and license

Created by [Felix Yang](https://github.com/felixpy) · [𝕏 @gofelixpy](https://x.com/gofelixpy) · [MIT license](LICENSE) · [Changelog](CHANGELOG.md)

Map data from OpenFreeMap, © OpenMapTiles and [©&nbsp;OpenStreetMap&nbsp;contributors](https://www.openstreetmap.org/copyright). Imagery © Esri and its providers, EOX. Terrain Tiles on AWS. Night lights from NASA GIBS. See [data and audio credits](docs/third-party.md).

For recreation only. Terrain, weather and instruments are approximations. Never use Tailfin for real navigation.
