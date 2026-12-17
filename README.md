# Game Library

**[🌐 Visit the website](https://azarov204.github.io/GameLibrary-electron/)** · [⬇ Download](https://github.com/Azarov204/GameLibrary-electron/releases)

A desktop library for your PC games, styled after Windows 95 (in modern colours, with light and dark modes). Runs on Windows and Linux.

[![Game Library's main window: a sidebar with search, sort and launcher filters next to a grid of game covers](docs/assets/home-dark.jpg)](https://azarov204.github.io/GameLibrary-electron/)

Built with **Electron**, **TypeScript**, **React** and **Vite** (via `electron-vite`), packaged with **electron-builder**.

## Getting started

Requires [Node.js](https://nodejs.org/) 22 or newer. On first install, npm may ask you to approve the install scripts for `electron` and `electron-winstaller` (`npm install-scripts approve <pkg>`); Electron needs its script to download its binary.

```sh
npm install
npm run dev        # start the app with hot reload
npm run typecheck  # type-check main, preload and renderer
```

## Building installers

```sh
npm run dist:win    # Windows: NSIS installer + portable .exe, in dist/
npm run dist:linux  # Linux: AppImage + tar.gz, in dist/
```

Build each platform on that platform (or in CI): Linux packages are best built on Linux or WSL.

## Features

- **Library grid**: game cards with cover art, sorted alphabetically by default. Hovering a card grows it slightly. Click a card to select it: the art dims and **Play** and **Details** buttons appear; click it again to close it. **Details** opens the game's page; the mouse back/forward buttons (or Alt+Left/Right) move between pages.
- **Details page**: hero image with the game's logo (or its name, if there is no logo), launcher, developer, publisher, release date, play time, last played, achievements and description. The heart at the bottom right of the hero adds the game to Favorites. **Add to collection** opens a list of your collections, where the game can be ticked into several at once or a new collection created (with no collections yet, you're asked to name the first one).
- **Collections** (under **Home** in the sidebar): each collection is a tile with a mosaic of up to four covers. Open one to see its games, filtered and sorted by the sidebar like the main grid; select a card and use **Remove** to take it out of the collection. Collections can be created, renamed and deleted; deleting a collection keeps its games.
- **Game settings** (**Settings...** on the details page):
  - *General*: name and launcher. The fetched details (developer, publisher, release date, description) can't be edited; **Fetch details** looks them up again. Also removes the game from the library.
  - *Locations*: change, open or clear the executable. **Change** opens the file picker at the current executable.
  - *Customization*: Icon, Logo, Hero and Cover tabs. Click the preview to choose your own image; **Fetch image** restores the original.
- **Settings page** (**Settings** at the top of the sidebar, under **Home**), in tabs:
  - *Appearance*: light or dark theme, card size.
  - *Library*: the games folder Add games starts browsing in, whether to look up details automatically when adding, and whether to minimize while a game runs.
  - *Artwork*: the optional SteamGridDB API key, and a button to look up missing artwork again.
  - *Delete games*: tick several games (with a filter and Select all) and delete them together, or delete all games. A backup is saved first; the games stay installed.
  - *Data & About*: open the data and backups folders, back up now, version.
- **Launchers**: Amazon Games, Battle.net, EA App, Epic Games, GOG, Riot Client, Rockstar Games, Steam, Torrent, Ubisoft Connect, Xbox and Other, listed alphabetically everywhere.
- **Sidebar**: regex search (case-insensitive; an invalid pattern falls back to plain text), sort options (click the active one again to reverse), launcher filters (only launchers that have games), Favorites (icon and name, click to open) and **Add games**.
- **Add games**: pick one executable, or scan a folder. A scan finds every executable and scores how likely each one is the game (engine files next to it, name matching its folder, file size, installer/crash-handler/updater names, and so on), then pre-selects the best match in each game folder. Hover the Match bar to see why. You can rename each game and change its launcher before adding.
- **Automatic details and artwork**: after a game is added, it is looked up on the Steam store (public endpoints, no API key) for its release date, description, developer, publisher, genres and achievement count, plus its icon, logo, hero image and cover. Artwork comes from Steam's CDN first, then SteamGridDB if you enter a free SteamGridDB API key under **Settings > Artwork**, then the store page's banner (hero) or the executable's icon. Steam games are matched exactly by app id, read from the Steam library on disk; other games are matched by name. If a game isn't found, rename it to its Steam store name in Settings and use **Fetch details**. Games not sold on Steam are not found; they get the icon from their executable.
- **Play time tracking**: launching a game from the app records the session length and last-played date.

## Where data lives

The library and its images are kept in the Electron user-data folder:

- Windows: `%APPDATA%\Game Library\`
- Linux: `~/.config/Game Library/`

`library.json` holds the games, collections and settings; `images/` holds every game's icon, logo, hero and cover; `backups/` holds automatic copies of `library.json` (the last 20, plus one before any game is removed).

## Project layout

```
src/
  shared/types.ts        types shared by every process
  main/                  Electron main process
    index.ts             window, image protocol, startup
    ipc.ts               handlers behind window.api
    store.ts             JSON library storage
    scanner.ts           folder scanning and game detection
    detect.ts            launcher detection and name cleanup
    launcher.ts          starting/stopping games, play time
    metadata.ts          Steam store lookups for details and artwork
    steamgriddb.ts       SteamGridDB artwork (optional API key)
    icons.ts             icon from a game's executable
  preload/index.ts       exposes window.api to the UI
  renderer/              React UI
    src/App.tsx
    src/components/      title bar, sidebar, grid, details, dialogs
    src/styles.css       the Win95 theme (light + dark)
docs/                    the project website (GitHub Pages)
openspec/                specs describing how the app behaves (OpenSpec)
```
