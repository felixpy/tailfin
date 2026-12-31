# Tailfin desktop and releases

## Installation

Use Chrome, Edge, Safari (Mac only) or Firefox with WebGPU and hardware acceleration enabled. Maps need an internet connection. The game and launcher are bundled. You don’t need Git, Node.js or Go.

[Download Tailfin](https://tailfin.felixpy.com/#download). If your browser can identify the right build, the main button downloads it directly. You can also pick a file under [System requirements](https://tailfin.felixpy.com/#installers).

- **Windows x64** — Save `Tailfin-Windows-x64.exe` where you want to keep it. Double-click to play.
- **Mac** — Choose `Tailfin-macOS-arm64.dmg` for Apple silicon or `Tailfin-macOS-x64.dmg` for Intel. Open the DMG, drag Tailfin into Applications and launch it there.

Windows builds are unsigned. The Mac app has an ad hoc signature without a Developer ID or notarization. Your system may block it. Keep system protections enabled and only open files you trust. See [Apple’s safety guidance](https://support.apple.com/en-us/102445).

<details>
<summary>Verify a download</summary>

Run the matching command in Downloads. Compare the SHA-256 hash with the release’s `checksums.txt`. A match checks file integrity only. If the hash differs, stop.

| Computer               | Command                                             |
| ---------------------- | --------------------------------------------------- |
| Windows x64            | PowerShell `Get-FileHash .\Tailfin-Windows-x64.exe` |
| Mac with Apple silicon | Terminal `shasum -a 256 Tailfin-macOS-arm64.dmg`    |
| Mac with Intel         | Terminal `shasum -a 256 Tailfin-macOS-x64.dmg`      |

</details>

## Startup and shutdown

The launcher serves the bundled game only on this computer at `127.0.0.1:37269`. If no window connects within a minute, the launcher reports an error and exits.

The launcher tries Chrome, Edge, Safari (Mac only), then Firefox. If none opens, the launcher asks the system’s default browser to open the game. Chrome and Edge open a dedicated window. Other browsers use a regular window or tab.

Use `--browser=auto` for the usual order or choose one browser with `--browser=chrome`, `--browser=edge`, `--browser=safari` (Mac), `--browser=firefox` or `--browser=default`. An explicit choice only tries that browser. For example, run `./Tailfin.app/Contents/MacOS/Tailfin --browser=safari` on Mac or `.\Tailfin-Windows-x64.exe --browser=firefox` in Windows PowerShell from the folder containing the app.

WebGPU availability depends on the browser, operating system, graphics hardware and settings. If the game opens but WebGPU cannot start, enable hardware acceleration and reload, or choose **Copy game link**. Keep that page open until the link loads in another browser on the same computer.

Close every Tailfin window or tab to quit. Other browser tabs can stay open. Each Tailfin page keeps a local event stream open while you play. After the last stream closes, the launcher waits eight seconds for a refresh or reconnect, then exits on the next one-second check and frees the port.

The `--serve-only` flag skips both browser launch and automatic shutdown. Stop a server you started in a terminal with Ctrl+C. If a process is still running, quit Tailfin in Activity Monitor on macOS or end the Tailfin task in Task Manager on Windows.

## Updates

- **Desktop** — Choose **Esc → What’s new → Check for updates**. Even beta builds check GitHub for stable releases only. Select the new version to download the matching installer. Verify the download, close Tailfin and replace the app or EXE.
- **Git checkout** — The menu shows development notes. On a clean tracking branch, run `git pull --ff-only`, `pnpm install --frozen-lockfile` and `pnpm dev`.

Photos and settings belong to a browser profile and address. Desktop and development builds keep separate collections. Export photos from **Album** before switching browsers, ending a private browsing session or clearing site data.

## Build and test

Use Node.js 24, the pnpm version in [package.json](../package.json), Go 1.24+ and uv for Python checks. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm check
go -C desktop test ./...
pnpm build:desktop
```

`pnpm build:desktop` embeds the game build (`dist/`) and license notices in the Go launcher under `.local/desktop/`. It defaults to the host architecture. Pass `windows-amd64`, `darwin-arm64` or `darwin-amd64` to select a target. Mac builds require macOS. Use `pnpm build:desktop --app-only` to skip the DMG.

Take a photo, close and relaunch. Check **Album** and **What’s new**. [CI](../.github/workflows/desktop-build.yml) starts all three binaries on their native platforms without opening a browser. It also checks the signature and architecture of both Mac apps.

## Preview the website

Open [website/index.html](../website/index.html) directly in a browser or serve the `website/` directory as static files. The gallery, aircraft selector and download links work without a build. Keep the directory together when copying it. The links point to the latest stable release.

To preview the release notes and versioned downloads that [GitHub Pages](../.github/workflows/pages.yml) publishes, generate a separate copy in `.local/website/`.

```sh
pnpm website:build
python3 -m http.server 8080 --bind 127.0.0.1 --directory .local/website
```

Check the [gallery](http://127.0.0.1:8080/#gallery) with a keyboard and copy a flight code. On desktop, pause the background flight. On a phone or with reduced motion or data saving enabled, check that the browser never requests `flight.mp4`.

Set `TAILFIN_RELEASE_MANIFEST` to a local copy of `latest.json` for versioned links, file sizes and the matching **Highlights** from `CHANGELOG.md`. Without it, the preview uses the latest stable links and unreleased highlights. Pages verifies the published files before deploying the static site. It never hosts the simulator or serves map requests.

To test actual downloads before publishing, put all three installers, `latest.json` and `notes.md` from the same release build in `.local/desktop/`. Run `pnpm website:build --local`. This preview copies and verifies the three installers under `.local/website/downloads/`. Keep that preview local. The next normal website build removes the copies.

## Release notes

Write for players upgrading from the last stable version. Start with `### Highlights`, the only section shown in the game and on the website. Use `### Improvements` and `### Fixes` for additional changes when needed. GitHub shows the full entry.

Include `### Upgrade Notes` only when a release breaks compatibility, requires a migration or changes system requirements. State who is affected, what changed and what they need to do. Keep routine installation, signing and browser guidance in [Installation](#installation) and [Updates](#updates).

Review any `### Breaking changes` in the generated draft. Handwritten notes replace the generated list, so carry over any steps players need to take.

## Publish a release

**One-time setup** — Enable GitHub Actions. In [Settings → Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), choose **GitHub Actions** as the source. Restrict `v*` tag creation to maintainers. If the [github-pages environment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) limits deployments, allow the `main` branch and `v*` tags.

1. **Branch from main.** In a full clone run `git fetch origin --tags` and `git switch -c codex/release-0.1.0 origin/main`. Preview Conventional Commits since the last reachable stable tag with `pnpm changelog --dry-run`. Running `pnpm changelog` refreshes only the generated block.
2. **Write the notes.** Add the [release notes](#release-notes) under `## Unreleased` in [CHANGELOG.md](../CHANGELOG.md), above the commit markers. Use one plain-text bullet per line in `### Highlights`. Run `pnpm release:prepare 0.1.0 --dry-run`, then repeat without `--dry-run`. Review `package.json` and the new `## 0.1.0` section. Without handwritten notes, the script uses commit suggestions that need editing.
3. **Merge and tag.** Run the checks above and merge the reviewed PR into `main`. Fetch the merged commit. Substitute its SHA in `git tag -a v0.1.0 MERGED_SHA -m "Tailfin 0.1.0"`, then run `git push origin refs/tags/v0.1.0`. [Desktop release](../.github/workflows/release.yml) validates the tag, ancestry, package version and notes, runs CI and creates a draft.
4. **Publish manually.** Inspect the notes, EXE, both DMGs, `checksums.txt` and `latest.json`. Test the downloads. [Set the stable release as latest and publish](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository). [Website](../.github/workflows/pages.yml) rebuilds from `main` using the published manifest. Test the live links and check for updates from an older build.

For subsequent releases use `patch`, `minor`, `major` or an explicit version. For example, publish `0.2.0-beta.1` as a prerelease with `beta.json`. Keep it off Latest. Prepare `0.2.0` explicitly when ready.

**Rollback** — Set the previous working stable release as latest and run **Actions → Website → Run workflow** on `main`. Verify the links again. Installed copies won’t downgrade automatically. Publish a corrective patch with a new tag.
