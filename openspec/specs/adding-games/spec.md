# adding-games Specification

## Purpose
How games get into the library: picking a single executable, or scanning a folder and choosing among the executables found.

## Requirements

### Requirement: Add one executable
The Add games dialog SHALL let the user pick a single executable, starting in the games folder from Settings. The game's name and launcher SHALL be suggested from its path, and the user SHALL be able to change both before adding.

#### Scenario: Picking an executable
- **WHEN** the user picks a game's executable
- **THEN** it is listed with a suggested name and launcher, ready to add

### Requirement: Folder scan
Scanning a folder SHALL find every executable in it (`.exe` on Windows; `.exe`, `.x86_64`, `.x86`, `.AppImage`, `.sh` and ELF binaries on Linux) and score from 0 to 100 how likely each is the game itself. The best match in each game folder SHALL be pre-selected, and hovering its Match bar SHALL show the reasons for its score. Redistributable, installer and similar folders SHALL be skipped. The scan SHALL stop at 7 folders deep, 200,000 entries or 30 seconds, and say when it was cut short.

#### Scenario: Game with helper programs
- **WHEN** a game folder holds the game, an uninstaller and a crash reporter
- **THEN** the game's executable scores highest and is pre-selected, and the helpers score low

#### Scenario: Already in the library
- **WHEN** a found executable is already in the library
- **THEN** it is marked as such and not pre-selected

### Requirement: Adding locks the dialog
While games are being added, the dialog's buttons SHALL be disabled so they cannot be added twice.

#### Scenario: Clicking Add twice
- **WHEN** the user clicks Add and adding is still in progress
- **THEN** the buttons are disabled until it finishes

### Requirement: Launchers
Every game SHALL have one launcher from: Amazon Games, Battle.net, EA App, Epic Games, GOG, Riot Client, Rockstar Games, Steam, Torrent, Ubisoft Connect, Xbox and Other. Every launcher list in the app SHALL be alphabetical with Other last. The launcher SHALL be detected from the executable's path where possible, and SHALL otherwise be Other.

#### Scenario: Steam game
- **WHEN** the executable is inside a Steam library's `steamapps\common` folder
- **THEN** the launcher is detected as Steam
