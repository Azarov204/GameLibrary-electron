# app-settings Specification

## Purpose
The app-wide Settings page, opened from the sidebar, organized in tabs.

## Requirements

### Requirement: Appearance tab
The Appearance tab SHALL let the user choose a light or dark theme and a card size (small, medium or large). Changes SHALL apply immediately and be remembered.

#### Scenario: Switching theme
- **WHEN** the user picks Dark
- **THEN** the whole app switches to dark colours at once

### Requirement: Library tab
The Library tab SHALL set the games folder where Add games and the executable picker start browsing, whether details are looked up automatically when adding games, and whether the app minimizes while a game runs.

#### Scenario: Games folder
- **WHEN** the user sets a games folder
- **THEN** Add games starts browsing there

### Requirement: Artwork tab
The Artwork tab SHALL explain where artwork comes from, let the user save, clear or get a SteamGridDB API key, and offer **Look up missing artwork**, which looks again for every game missing an icon, logo, hero or cover and keeps images already present.

#### Scenario: Looking up missing artwork
- **WHEN** the user clicks **Look up missing artwork**
- **THEN** only games with missing images are looked up, and existing images are kept

### Requirement: Delete games tab
The Delete games tab SHALL list every game with a checkbox, a filter, **Select all** and **Select none**. The user SHALL be able to delete the ticked games together, or delete all games, after a confirmation. A backup SHALL be saved first, and the games' files on disk SHALL NOT be touched.

#### Scenario: Deleting several games
- **WHEN** the user ticks three games, clicks delete and confirms
- **THEN** a backup is made, then the three games leave the library and their collections

### Requirement: Data & About tab
The Data & About tab SHALL open the data folder and the backups folder, show how many backups exist and when the last was made, offer **Back up now**, and show the app version.

#### Scenario: Manual backup
- **WHEN** the user clicks **Back up now**
- **THEN** a copy of the library is saved to the backups folder and the backup count updates
