# app-updates Specification

## Purpose

How the app finds out about new versions on GitHub Releases, downloads them and installs them.

## Requirements

### Requirement: Automatic update checks
When automatic checks are on (the default), the installed app SHALL check GitHub Releases for a newer version shortly after starting and then every 6 hours. Development builds SHALL NOT check.

#### Scenario: New version released
- **WHEN** the app starts and a newer release exists on GitHub
- **THEN** the app finds it within a few seconds without the user doing anything

#### Scenario: Checks turned off
- **WHEN** the user has turned off "Check for updates automatically"
- **THEN** the app only checks when the user clicks **Check for updates**

### Requirement: Self-updating builds
The Windows installer build and the Linux AppImage SHALL download a newer version in the background and then offer **Restart to update**, which closes the app, installs the update and starts the new version. A downloaded update that the user does not restart for SHALL be installed when the app quits.

#### Scenario: Update downloaded
- **WHEN** a newer version has finished downloading
- **THEN** the title bar shows a **Restart to update** button

#### Scenario: Restarting while a game runs
- **WHEN** the user clicks **Restart to update** while a game started from the app is running
- **THEN** the app asks for confirmation first, because that session's play time would not be recorded

#### Scenario: Not restarting
- **WHEN** an update is downloaded and the user quits the app normally
- **THEN** the update is installed, and the next start runs the new version

### Requirement: Builds that cannot update themselves
The portable Windows .exe and the Linux tar.gz SHALL only report that a newer version exists, with a button that opens its release page.

#### Scenario: Portable build
- **WHEN** the portable .exe finds a newer version
- **THEN** the title bar shows that the version is available, and clicking it opens the release page in the browser

### Requirement: Updates section in Settings
Settings > Data & About SHALL show the current version, an update status line, a **Check for updates** button, the setting to check automatically, and, depending on the state, **Restart to update**, **Download** or a link to the release notes.

#### Scenario: Manual check, up to date
- **WHEN** the user clicks **Check for updates** and no newer version exists
- **THEN** the status reads that Game Library is up to date

#### Scenario: Check fails
- **WHEN** the check fails, e.g. with no internet connection
- **THEN** the status shows the error, and nothing else in the app is affected

### Requirement: Pre-releases
Pre-release versions SHALL only be offered to users already running a pre-release.

#### Scenario: Stable user
- **WHEN** a user on 0.2.0 checks and the newest release is 0.3.0-beta.1
- **THEN** no update is offered
