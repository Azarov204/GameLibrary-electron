# game-details Specification

## Purpose
The page that shows one game: its artwork, details and play history, with buttons to play it, favorite it, add it to collections and open its settings.

## Requirements

### Requirement: Details page content
The details page SHALL show a hero image with the game's logo over it, or the game's name when there is no logo. It SHALL show an About box with the description, and an Information table with launcher, developer, publisher, release date, genres, play time, last played, achievements and date added. Details that are still being looked up SHALL read "Looking up..."; missing details SHALL read "Unknown".

#### Scenario: Game with a logo
- **WHEN** the game has a logo image
- **THEN** the logo is shown on the hero image instead of the game's name

#### Scenario: Details being fetched
- **WHEN** the game's details are still being looked up online
- **THEN** the missing fields read "Looking up..." until the lookup finishes

### Requirement: Toolbar
The toolbar SHALL have **◀ Library**, **▶ Play** (or **■ Stop** while the game runs), **+ Add to collection** and **⚙ Settings...** buttons.

#### Scenario: Playing from details
- **WHEN** the user clicks **▶ Play**
- **THEN** the game starts and the button changes to **■ Stop**, with "Running now" shown on the hero

### Requirement: Favorite heart
A heart button at the bottom right of the hero SHALL toggle whether the game is a favorite, filled red when it is. The launcher badge SHALL sit to the left of the heart.

#### Scenario: Adding a favorite
- **WHEN** the user clicks the empty heart
- **THEN** the heart fills, and the game appears in the sidebar's Favorites list

### Requirement: Collection count on the button
When the game is in one or more collections, the **+ Add to collection** button SHALL show how many, e.g. "(2)".

#### Scenario: Game in two collections
- **WHEN** the game is in two collections
- **THEN** the button reads "+ Add to collection (2)"
