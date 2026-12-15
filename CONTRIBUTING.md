# Contributing to Tailfin

[Start a flight](README.md#first-flight) and tell us what you saw. A [flyby](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml), a more natural [translation](src/i18n/messages) or a [reproducible bug](https://github.com/felixpy/tailfin/issues/new?template=bug.yml) all help. Report sensitive issues [privately](SECURITY.md).

## Changes

[Architecture](docs/architecture.md) maps a flight from input to rendering. [Aircraft and media](docs/assets.md) covers rebuilding the models.

An issue can help coordinate changes to default controls, saved flights or asset formats. Push a focused branch to your fork and open a PR against `main`. Use a Conventional Commit title such as `fix(camera): keep the wing visible during a turn`.

## Before merge

Run `pnpm check` locally. [CI](.github/workflows/ci.yml) runs the same checks for every contributor. For a shorter loop, use `pnpm test` with a test path. Include a regression test for a reproducible defect.

- **Interface** — Reuse [shared controls](src/ui/Controls.tsx) or `@ui-sdk/react`. Try keyboard navigation and a long translation in a narrow window.
- **Flight or graphics** — After the build, start `pnpm preview`. In another terminal run `pnpm playtest:fleet` and `pnpm playtest` with WebGPU Chrome on macOS. Compare the same [flight](docs/recording.md), lighting and camera in motion. If you lack a GPU, include reproduction steps so a maintainer can verify before merge.

Maintainers check the player-visible result, passing checks and unresolved risks. Coordinate follow-up commits in the PR and preserve the original authorship. CI updates the [changelog](CHANGELOG.md) on `main`. Preview it with `pnpm changelog --dry-run`.

## Repository media

Keep original footage and personal information out of the repository. [Credit the sources](docs/third-party.md) behind any new asset.
