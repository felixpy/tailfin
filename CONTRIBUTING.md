# Contributing to Tailfin

[Start a flight](README.md#first-flight) and tell us what you saw. A [flyby](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml), a more natural [translation](src/i18n/messages) or a [reproducible bug](https://github.com/felixpy/tailfin/issues/new?template=bug.yml) all help. Report sensitive issues [privately](SECURITY.md).

## Changes

[Architecture](docs/architecture.md) maps a flight from input to rendering. [Aircraft and media](docs/assets.md) covers rebuilding the models.

Run `pnpm check` for the [same checks as CI](.github/workflows/ci.yml). For a shorter loop, use `pnpm test` with a test path. Use a Conventional Commit title such as `fix(camera): keep the wing visible during a turn` for the pull request.

The [changelog](CHANGELOG.md) is updated when preparing a release. With a full Git history, preview the entries with `pnpm changelog --dry-run` and run `pnpm changelog` to update the file for review.

Describe what a player can do differently and how you checked it. For a visual change, compare the same flight, light and camera in motion. For an interface change, try a keyboard and a narrow window with a long translation. A [recording plan](docs/recording.md) can make a subtle issue easy to reproduce.

## Repository media

Keep original footage and personal information out of the repository. [Credit the sources](docs/third-party.md) behind any new asset.
