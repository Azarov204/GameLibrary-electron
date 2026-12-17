# app-shell Specification

## Purpose
The app's window, look, page navigation and status bar, on Windows and Linux.

## Requirements

### Requirement: Platforms
The app SHALL run on Windows and Linux, as an Electron app written in TypeScript and React.

#### Scenario: Packaging
- **WHEN** the app is packaged
- **THEN** Windows gets an installer and a portable .exe, and Linux gets an AppImage and a tar.gz

### Requirement: Look
The app SHALL look like Windows 95 (raised and sunken square edges, no rounded corners, group boxes with titles inside their borders) in modern colours, with light and dark themes.

#### Scenario: Light theme
- **WHEN** the light theme is on
- **THEN** the app uses a grey palette with cards that stand out clearly from the background

### Requirement: Title bar
The window SHALL be frameless with its own title bar showing the app name and large minimize, maximize/restore and close buttons with even gaps between them.

#### Scenario: Window buttons
- **WHEN** the user clicks the title bar's minimize, maximize or close button
- **THEN** the window minimizes, maximizes or restores, or closes

### Requirement: Sidebar navigation
The top of the sidebar SHALL have **Home**, **Collections** and **Settings** buttons, highlighting the current page. Below them SHALL be search, sort, launcher filters, Favorites and an **Add games** button.

#### Scenario: Going home
- **WHEN** the user clicks **Home** from any page
- **THEN** the library grid is shown

### Requirement: Back and forward
The app SHALL keep a history of visited pages. The mouse's back and forward side buttons, and Alt+Left / Alt+Right, SHALL move through it, except while a dialog is open. Pages for removed games or collections SHALL be dropped from the history.

#### Scenario: Mouse back button
- **WHEN** the user opens a game's details and presses the mouse back button
- **THEN** the previous page is shown again

### Requirement: Status bar
The status bar SHALL show the number of games, the current sort and the number of collections.

#### Scenario: Status bar
- **WHEN** the library has 23 games and 2 collections, sorted alphabetically
- **THEN** the status bar reads "23 games", "Sorted by Alphabetical ▲" and "2 collections"
