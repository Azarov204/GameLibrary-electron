# library-browsing Specification

## Purpose
How the user finds games in the library: the grid of game cards on the Home page and the sidebar's search, sort, launcher filters and Favorites list.

## Requirements

### Requirement: Game card grid
The Home page SHALL show every game that passes the current search and launcher filters as a card with its cover art and name, in the current sort order. The grid SHALL fit as many cards per row as the window allows, at the card size chosen in Settings.

#### Scenario: Library has games
- **WHEN** the user opens the Home page and the library has games
- **THEN** each matching game is shown as a card with its cover and name

#### Scenario: Empty library
- **WHEN** the library has no games
- **THEN** the grid is replaced by a "Your library is empty" message with an **Add games** button

#### Scenario: Nothing matches
- **WHEN** the library has games but none match the search and launcher filters
- **THEN** a "No matches" message is shown

### Requirement: Card hover
A game card SHALL grow slightly while the mouse is over it, to show that it is in focus.

#### Scenario: Hovering a card
- **WHEN** the mouse pointer moves over a card
- **THEN** the card scales up slightly above its neighbours, and returns to normal size when the pointer leaves

### Requirement: Card selection
Clicking a card SHALL select it: its art dims and **Play** (or **Stop** while the game runs) and **Details** buttons appear on it. Clicking the selected card again SHALL close it. There SHALL be no separate Close button. Only one card SHALL be selected at a time. Opening a game's details page SHALL require the **Details** button; clicking a card never opens it directly.

#### Scenario: Selecting a card
- **WHEN** the user clicks a card that is not selected
- **THEN** that card is selected and shows its buttons, and any other selected card closes

#### Scenario: Closing a selected card
- **WHEN** the user clicks the selected card anywhere except its buttons
- **THEN** the card closes

#### Scenario: Keyboard
- **WHEN** a card has keyboard focus and the user presses Enter or Space
- **THEN** the card toggles between selected and closed

#### Scenario: Clicking empty space
- **WHEN** the user clicks the grid outside any card
- **THEN** the selected card closes

#### Scenario: Running game
- **WHEN** a game is running
- **THEN** its card shows a "Running" badge, and when selected offers **Stop** instead of **Play**

### Requirement: Regex search
The sidebar's search box (placeholder "Filter Library") SHALL filter games by name using a case-insensitive regular expression. An invalid pattern SHALL fall back to a plain-text, case-insensitive match instead of showing an error.

#### Scenario: Regex search
- **WHEN** the user types `^the` in the search box
- **THEN** only games whose names start with "the" (in any case) are shown

#### Scenario: Invalid pattern
- **WHEN** the user types a pattern that is not a valid regex, such as `(`
- **THEN** games whose names contain that text are shown and no error appears

### Requirement: Sort options
The sidebar SHALL offer these sorts: Alphabetical (default, A to Z), Release date, Last played, Play time, Recently added and Launcher. Clicking the active sort again SHALL reverse its direction. Games missing the sorted value SHALL always come last, whichever the direction, and ties SHALL be broken by name. The chosen sort SHALL be remembered between runs.

#### Scenario: Reversing a sort
- **WHEN** the user clicks the sort that is already active
- **THEN** the order reverses and the arrow next to it flips

#### Scenario: Missing values
- **WHEN** games are sorted by Release date and some games have no release date
- **THEN** those games are listed after all games that have one

### Requirement: Launcher filters
The sidebar SHALL list a checkbox for each launcher that has at least one game, with its game count, in the app's standard launcher order. Unticking a launcher SHALL hide its games. **All** and **None** SHALL tick or untick every launcher. The filters SHALL be remembered between runs.

#### Scenario: Launcher with no games
- **WHEN** no game in the library uses a launcher
- **THEN** that launcher is not listed

#### Scenario: Hiding a launcher
- **WHEN** the user unticks Steam
- **THEN** Steam games are hidden from the grid and from collection views

### Requirement: Favorites list
The sidebar SHALL list favorite games with their icon and name. Clicking one SHALL open its details page.

#### Scenario: Opening a favorite
- **WHEN** the user clicks a game in the Favorites list
- **THEN** that game's details page opens
