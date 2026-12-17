## 1. Packaging
- [x] 1.1 Add `electron-updater` as a runtime dependency
- [x] 1.2 Add a GitHub `publish` entry to `electron-builder.yml` and a `repository` field to `package.json`
- [x] 1.3 Upload `latest.yml`, `latest-linux.yml` and `*.blockmap` from the release workflow

## 2. Main process
- [x] 2.1 `src/main/updater.ts`: update state machine using electron-updater for the installer and AppImage builds, and the GitHub API for portable and tar.gz builds
- [x] 2.2 Check at startup and every 6 hours when the `autoUpdate` setting is on
- [x] 2.3 IPC: get state, check, install, open release page, and state change events

## 3. UI
- [x] 3.1 Title bar button for downloading / ready / available states
- [x] 3.2 Confirmation before restarting while a game runs
- [x] 3.3 Updates section in Settings > Data & About with the automatic-check setting

## 4. Check
- [x] 4.1 Type-check and build; package the Windows app and confirm `app-update.yml` and `latest.yml` are produced
- [x] 4.2 Update the README and CHANGELOG
