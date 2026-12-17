# game-launching Specification

## Purpose
Starting and stopping games from the app, and recording how long and when they were played.

## Requirements

### Requirement: Starting a game
**Play** SHALL start the game's executable in its own folder, detached from the app. A game that is already running SHALL NOT be started twice. If "minimize while a game runs" is on in Settings, the app window SHALL minimize when the game starts.

#### Scenario: Launch fails
- **WHEN** the executable is missing, not set, or cannot be run
- **THEN** a message explains why, e.g. that no executable is set and it can be chosen in Settings > Locations

#### Scenario: Windows executable on Linux
- **WHEN** the user plays a `.exe` game on Linux
- **THEN** a message explains that Windows executables can't be started directly yet

### Requirement: Stopping a game
**Stop** SHALL end the running game, including any child processes it started.

#### Scenario: Stopping
- **WHEN** the user clicks **Stop** on a running game
- **THEN** the game and its child processes end, and the card and details page stop showing it as running

### Requirement: Play time tracking
When a game started from the app exits, the session length SHALL be added to its play time and its last-played date SHALL be set to when it started.

#### Scenario: Session recorded
- **WHEN** the user plays a game for 30 minutes and quits it
- **THEN** its play time grows by about 30 minutes and Last played shows today
