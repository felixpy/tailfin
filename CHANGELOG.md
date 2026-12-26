# Changelog

## Unreleased

<!-- commits:start -->

<!-- commits:end -->

## 0.1.1

### Highlights

- Fly in Safari on Mac or Firefox on Mac and Windows. If none of the supported browsers opens, Tailfin tries your default browser.
- If WebGPU can’t start, copy the game link and open it in another browser on the same computer.
- Tailfin now retries missing map tiles after a temporary network failure.

### Updating from 0.1.0

Close Tailfin and [replace the app or EXE](https://tailfin.felixpy.com/#installers). In the same browser profile, your photos and settings stay in place. Before switching browsers, download any photos you want to keep from Album.

Playing requires WebGPU and hardware acceleration. Windows builds are unsigned. Mac builds use an ad hoc signature and are not notarized. See the [installation guide](https://github.com/felixpy/tailfin/blob/v0.1.1/docs/releases.md#installation) to verify your download.

## 0.1.0

### Highlights

- Download Tailfin for Windows or macOS. It opens in a dedicated Chrome or Edge window.
- Switch aircraft in flight without losing your position. Each aircraft has its own cruise altitude and flight limits.
- Ride Vesper over the Alps. Hold the minus key to glide and press V to breathe fire.
- Fly with Kite the robot or choose a fighter pilot in the hangar. Press J to wave from your seat.
- Launch the Buran shuttle from the An-225 or drop relief supplies from the C-17.

### Installation

Choose [the right download for your computer](https://tailfin.felixpy.com/#installers). On Windows, run the EXE. On Mac, open the DMG and drag Tailfin to Applications. You don’t need Git or Node.js.

### Compatibility

- Flying requires a WebGPU-capable browser with hardware acceleration and an internet connection for maps.
- The desktop app has its own local address. Reopen the development server in your original browser profile to access earlier photos and settings.
- Windows builds are unsigned. The macOS app uses an ad hoc signature and has not been notarized.

## Initial build

- Explore Earth, change the weather and take photographs in WebGPU. [First flight](README.md#first-flight)
- Customize aircraft, switch languages in flight and [share a view](docs/sharing.md) by landmark or coordinates.
- [Build aircraft](docs/assets.md), [extend the flight model](docs/architecture.md) and [record a camera plan](docs/recording.md) with per-frame map checks.
