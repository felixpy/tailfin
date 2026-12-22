# Contributing to Tailfin

[Start a flight](README.md#first-flight) and tell us what you saw. A [flyby](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml), a more natural [translation](src/i18n/messages) or a [reproducible bug](https://github.com/felixpy/tailfin/issues/new?template=bug.yml) all help. Report sensitive issues [privately](SECURITY.md).

## Changes

[Architecture](docs/architecture.md) maps a flight from input to rendering. [Aircraft and media](docs/assets.md) covers rebuilding the models.

An issue can help coordinate changes to default controls, saved flights or asset formats. Open a focused PR from your fork against `main`. Use a Conventional Commit title such as `fix(camera): keep the wing visible during a turn`.

## Before merge

Run `pnpm check` for the [same checks as CI](.github/workflows/ci.yml). For a shorter loop, use `pnpm test` with a test path.

- **Behavior** — Identify what could break and point to the tests that cover it. Add a focused test where coverage is missing. For a reproducible defect, show that the test fails before the fix and passes after it.
- **Real-world details** — Link the reference that supports the change, explain what you compared and flag any approximations.
- **Interface** — Reuse [shared controls](src/ui/Controls.tsx) or `@ui-sdk/react`. Try keyboard navigation and a long translation in a narrow window.
- **Flight or graphics** — After the build, start `pnpm preview`. Run `pnpm playtest:fleet` and `pnpm playtest` in another terminal with WebGPU Chrome on macOS. Compare the same [flight](docs/recording.md), light and camera before and after. Show motion in a clip or provide steps to replay it. If you lack a GPU, a maintainer can verify the replay before merge.

Maintainers review the player-visible result, passing checks and unresolved risks. Coordinate follow-up commits in the PR and preserve the original authorship.

For launcher changes, run `go -C desktop test ./...` and [test the packaged app](docs/releases.md#build-and-test). For website changes, [preview the static site](docs/releases.md#preview-the-website) on a narrow screen and with a keyboard.

Describe player-visible changes in your PR. Maintainers [prepare the release](docs/releases.md#publish-a-release) on a separate branch and write the in-game highlights in [CHANGELOG.md](CHANGELOG.md).

## Repository media

Keep original footage and personal information out of the repository. [Credit the sources](docs/third-party.md) behind new assets and identify the terms that permit redistribution.
