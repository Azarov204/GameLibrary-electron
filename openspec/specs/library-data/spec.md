# library-data Specification

## Purpose
Where the library is stored on disk and how it is protected against loss.

## Requirements

### Requirement: Storage location
The library SHALL be kept in the Electron user-data folder (`%APPDATA%\Game Library\` on Windows, `~/.config/Game Library/` on Linux). `library.json` SHALL hold the games, collections and settings; `images/` SHALL hold every game's artwork; `backups/` SHALL hold backups of `library.json`.

#### Scenario: First run
- **WHEN** the app starts with no data folder
- **THEN** it creates the folder with an empty library

### Requirement: Safe writes
Saving the library SHALL write to a temporary file and then replace `library.json`, so a crash mid-save never leaves a half-written library. The app SHALL re-read the file if it changed on disk.

#### Scenario: Crash while saving
- **WHEN** the app is killed while saving
- **THEN** `library.json` still holds the last complete save

### Requirement: Backups
The app SHALL copy `library.json` to `backups/` before any save that removes games, at most every 15 minutes while changes are made, and whenever the user asks. It SHALL keep the 20 most recent backups. A library file that cannot be read SHALL be copied to `backups/` before anything else is written.

#### Scenario: Removing games
- **WHEN** games are removed from the library
- **THEN** a "before-removal" backup that still lists them is saved first

#### Scenario: Unreadable file
- **WHEN** `library.json` is corrupt at startup
- **THEN** a copy is saved to `backups/` before the app starts with an empty library

### Requirement: Removing games keeps files
Removing games from the library SHALL NOT delete or change anything in the games' install folders.

#### Scenario: Deleting all games
- **WHEN** the user deletes all games from the library
- **THEN** the games stay installed on disk
