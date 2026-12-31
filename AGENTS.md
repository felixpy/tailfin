# Tailfin

## Development

- Keep aircraft-specific behavior in the [aircraft module or plugin](docs/architecture.md#choosing-an-extension-point).
- Use the simulation clock for gameplay so pausing also stops timers and animations.
- Share commands across keyboard, gamepad and menus. Match localized HUD hints to the active controls.
- Preserve saved photos, settings and shared flight codes. Test older data when changing formats.
- Cover behavior changes with focused tests. Run `pnpm check` and follow the [checks for your change](CONTRIBUTING.md#before-merge).

## Code Review Rules

Judge representations of the real world against credible references. Check scale, physical relationships and motion in the running simulator. Identify simplifications that could mislead a player.

Watch transitions in live WebGPU for judder, ghosting and lost scale. When inputs or external data change or disappear, can the pilot still understand and control the flight?

## Release Notes

Follow the [release guide](docs/releases.md#release-notes). Include upgrade steps only when a release breaks compatibility, requires a migration or changes system requirements.
