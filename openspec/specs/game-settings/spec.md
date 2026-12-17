# game-settings Specification

## Purpose
The per-game settings dialog, opened from the details page, where the user edits a game's name, launcher, executable and artwork, or removes the game.

## Requirements

### Requirement: General tab
The General tab SHALL let the user change the game's name and launcher. The fetched details (developer, publisher, release date, description) SHALL be shown read-only. **Fetch details** SHALL look the game up online again. The tab SHALL also offer removing the game from the library, after a confirmation.

#### Scenario: Renaming
- **WHEN** the user changes the name and applies
- **THEN** the game's name is updated everywhere in the app

#### Scenario: Empty name
- **WHEN** the name field is empty
- **THEN** the change cannot be applied

#### Scenario: Removing a game
- **WHEN** the user confirms removing the game
- **THEN** the game leaves the library and every collection; its files on disk are untouched

### Requirement: Locations tab
The Locations tab SHALL show the game's executable path with **Change**, **Open folder** and **Clear** buttons. **Change** SHALL open a file picker starting at the current executable, or at its folder if the file is gone, or at the games folder from Settings when there is no executable. The app SHALL NOT track save-file locations.

#### Scenario: Changing the executable
- **WHEN** the user clicks **Change** on a game whose executable exists
- **THEN** the file picker opens with that executable already selected in its folder

#### Scenario: Executable cleared
- **WHEN** the executable has been cleared
- **THEN** **Open folder** and **Clear** are disabled, and playing the game explains that no executable is set

### Requirement: Customization tab
The Customization tab SHALL have Icon, Logo, Hero and Cover tabs, each with a preview. Clicking the preview or **Choose image...** SHALL let the user pick their own image. **Fetch image** SHALL download the original again, and a remove button SHALL clear the image.

#### Scenario: Custom cover
- **WHEN** the user picks an image file on the Cover tab
- **THEN** that image becomes the game's cover on its card and in collections
