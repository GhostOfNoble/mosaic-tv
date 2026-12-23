# Mosaic for Vega OS

This folder is Mosaic for Fire TV sticks that run Amazon's Vega OS, which can't install Android apps.
It is a modified copy of [NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart) (GPL-3.0; see `LICENSE`).

- Upstream commit: `e36ee8b53983f6072abb53ce9acca865460bd7be` (version 1.8.1, 23 Dec 2026).
- The first commit of this folder is the unchanged upstream source (without `.husky`). Everything after it is Mosaic's.

## Taking a newer upstream version

In a checkout of NuvioTVSmart: `git diff --binary <old commit> <new commit> > /tmp/up.patch`.
In this repo: `git apply --3way --directory=vega-app /tmp/up.patch`, then update the commit above.

## What Mosaic changes

- Name, icon (`vega/icon/`), wordmark, Majorelle theme with gold focus, Marcellus and Jost fonts. Nuvio's icons and
  launch films stay in the source but `scripts/stage-vega.mjs` leaves them out of the package.
- App ID `com.noble.nuviotv`, so it installs next to Nuvio (`com.nuvio.tv`).
- Updates come from this repo's latest release: `Mosaic-Vega-armv7.vpkg` and `Mosaic-Vega-UI-1.0.<build>-<shell>.zip`.
  The release tag `v…-noble.<build>` is read as version `1.0.<build>`.
- The theme and font stay on the device and aren't synced, so the official Nuvio app on the same account keeps its own.

## Building

Run "Build Vega test package" in GitHub Actions. The package is kept with the run (version `0.9.<run>`), not on the
Releases page. `release.yml` doesn't build Vega yet: that waits for the first version's sign-off on the TV.

Install the `.vpkg` with Nuvio TV Installer's local file option. Its Launch, Update, Uninstall and Logs buttons always
act on Nuvio, not Mosaic.

### Build machine

Upstream builds on macOS. Mosaic builds on Ubuntu x86_64 (`ubuntu-24.04`), which Amazon's Vega SDK also supports.
That needs three small changes in `scripts/prepare-vega-engine.sh` and `scripts/prepare-vega-local.sh`: the CPU
count, the `sed` call, and Go, which must already be on `PATH` in the version the script pins. Keep them when
taking an upstream update. The video player needs
Java 21 or newer, printing its version on the first line (unset `JAVA_TOOL_OPTIONS`).
