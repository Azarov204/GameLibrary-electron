# collections Specification

## Purpose
User-made groups of games. A game can be in any number of collections; collections are browsed from the Collections section of the sidebar.

## Requirements

### Requirement: Collection names
Every collection SHALL have a non-empty name of at most 60 characters. Two collections SHALL NOT share a name, compared case-insensitively.

#### Scenario: Duplicate name
- **WHEN** the user tries to create or rename a collection to "open world" while "Open world" exists
- **THEN** it is refused with the message: There is already a collection called "open world".

### Requirement: Add to collection dialog
**+ Add to collection** on the details page SHALL open a dialog listing every collection with a checkbox, ticked for the collections the game is already in. The user SHALL be able to tick several. OK SHALL put the game in exactly the ticked collections.

#### Scenario: Adding to several collections
- **WHEN** the user ticks two collections and presses OK
- **THEN** the game is in both collections

#### Scenario: Unticking
- **WHEN** the user unticks a collection the game was in and presses OK
- **THEN** the game is removed from that collection

### Requirement: New collection from the dialog
The Add to collection dialog SHALL have a "New collection" field with a **Create** button; a collection created there SHALL come ticked. A name typed but not yet created SHALL be created, and ticked, when the user presses OK. A typed name that matches an existing collection SHALL tick that collection instead of creating a duplicate.

#### Scenario: Creating from the dialog
- **WHEN** the user types "Backlog" and clicks **Create**
- **THEN** a "Backlog" collection is created and comes ticked in the list

#### Scenario: Typed name matches an existing collection
- **WHEN** the user types "open world" in the New collection field while "Open world" exists, and presses OK
- **THEN** the game is added to "Open world" and no new collection is made

### Requirement: First collection
When no collections exist, the Add to collection dialog SHALL ask the user to name their first collection instead of showing an empty list. OK SHALL create it with the game in it.

#### Scenario: No collections yet
- **WHEN** the user opens Add to collection and there are no collections
- **THEN** the dialog asks for the first collection's name, and OK creates it containing the game

### Requirement: Collections section
The sidebar SHALL have a **Collections** button under **Home**. It SHALL open a page of collection tiles sorted by name, each showing a mosaic of up to four covers, the name and the game count, plus a **+ New collection** button. A collection with no games SHALL show "Empty". With one, two or three games, the covers SHALL fill the whole mosaic.

#### Scenario: Opening the Collections page
- **WHEN** the user clicks **Collections** in the sidebar
- **THEN** every collection is shown as a tile, sorted by name

#### Scenario: No collections
- **WHEN** there are no collections
- **THEN** the page explains collections and offers to create one

### Requirement: Collection view
Clicking a tile SHALL open the collection: a toolbar with **◀ Collections**, the name, the game count, **Rename** and **Delete collection**, above a game grid. The grid SHALL use the sidebar's search, sort and launcher filters, like the Home grid. A selected card SHALL have an extra **Remove** button that takes the game out of the collection.

#### Scenario: Removing a game from a collection
- **WHEN** the user selects a card in a collection and clicks **Remove**
- **THEN** the game leaves the collection but stays in the library

#### Scenario: Renaming
- **WHEN** the user renames a collection
- **THEN** the new name shows in the toolbar and on its tile

### Requirement: Deleting a collection
**Delete collection** SHALL ask for confirmation, stating that only the collection is deleted and its games stay in the library. After deletion the app SHALL return to the Collections page.

#### Scenario: Deleting
- **WHEN** the user confirms deleting a collection
- **THEN** the collection is gone, its games remain in the library, and the Collections page is shown

### Requirement: Collections follow the library
When a game is removed from the library, it SHALL be removed from every collection. The status bar SHALL show how many collections exist.

#### Scenario: Game deleted
- **WHEN** a game that is in a collection is removed from the library
- **THEN** the collection's game count drops by one
