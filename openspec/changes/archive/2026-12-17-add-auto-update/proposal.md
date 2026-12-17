## Why
Releases are now published on GitHub, but users only find out about a new version by visiting the Releases page. The app should tell them, and update itself where it can.

## What Changes
- The installed app (Windows installer, Linux AppImage) checks GitHub Releases for a newer version at startup and every 6 hours, downloads it in the background, and offers **Restart to update**. If the user doesn't restart, it installs when the app quits.
- The portable Windows .exe and the Linux tar.gz can't replace themselves, so they only say that a new version is out and link to its download page.
- A title bar button shows when an update is downloading, ready, or available to download.
- Settings > Data & About gets an Updates section: the current version, **Check for updates**, update status, and a setting to turn automatic checks off.
- The release workflow also publishes the files the updater reads (`latest.yml`, `latest-linux.yml`, `.blockmap`).
- Pre-releases are only offered to users already running a pre-release.

## Capabilities

### New Capabilities
- `app-updates`: checking for, downloading and installing new versions of the app.

### Modified Capabilities
None.

## Impact
- New dependency: `electron-updater`.
- `electron-builder.yml` gets a GitHub `publish` entry so builds embed the update source.
- New main-process module `src/main/updater.ts`; new IPC channels and `window.api` methods; a new `autoUpdate` setting.
- `.github/workflows/release.yml` uploads the update metadata files.
