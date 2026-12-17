# Changelog

All notable changes to Game Library are listed here, newest first.
Each release's notes on GitHub are taken from its section below.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/):
a **major** change (1.0.0 → 2.0.0) breaks something, a **minor** change (0.1.0 → 0.2.0) adds features, a **patch** (0.1.0 → 0.1.1) fixes bugs.

## [Unreleased]

### Added
- Automatic updates. The Windows installer and the Linux AppImage download new versions in the background and offer **Restart to update** in the title bar; otherwise the update installs when you close the app. The portable .exe and the tar.gz tell you when a new version is out.
- Settings > Data & About has an Updates section with **Check for updates** and a setting to turn automatic checks off.

## [0.1.0]

The first release.

### Added
- Library grid of game cards with cover art. Click a card to show **Play** and **Details**, and click it again to close it.
- Details page with hero artwork, logo, description, developer, publisher, release date, genres, play time and achievements.
- Favorites, pinned to the sidebar.
- Collections: put games in as many collections as you like, and browse them from the sidebar.
- Regex search, six sort orders and launcher filters.
- Add games by picking an executable or scanning a folder; the scanner picks the real game executable in each folder.
- Automatic details and artwork from Steam, then SteamGridDB (with an optional key), PCGamingWiki and Wikipedia.
- Launchers: Amazon Games, Battle.net, EA App, Epic Games, GOG, Riot Client, Rockstar Games, Steam, Torrent, Ubisoft Connect, Xbox and Other.
- Per-game settings: name, launcher, executable and custom artwork.
- Settings page: theme, card size, games folder, artwork, bulk delete, backups.
- Play time tracking.
- Automatic backups of the library.
- Light and dark themes in a Windows 95 style.
