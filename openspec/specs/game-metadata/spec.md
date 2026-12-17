# game-metadata Specification

## Purpose
Looking games up online for their details and artwork, without the user needing an API key.

## Requirements

### Requirement: Automatic lookup
When games are added, and "look up details when adding" is on in Settings (default on), each game SHALL be looked up online in the background for its release date, description, developer, publisher, genres and achievement count, plus its icon, logo, hero image and cover.

#### Scenario: Adding a Steam game
- **WHEN** a Steam game is added
- **THEN** its details and artwork appear once the lookup finishes, matched by the app id read from the Steam library on disk

### Requirement: Matching
Steam games SHALL be matched exactly by app id. Other games SHALL be matched by name on the Steam store. Games not found on Steam SHALL fall back to PCGamingWiki and Wikipedia for details and artwork. A game that is not found anywhere SHALL keep the icon from its executable.

#### Scenario: Game not sold on Steam
- **WHEN** a game is not on the Steam store, such as Need for Speed Underground 2
- **THEN** its details and cover are taken from PCGamingWiki or Wikipedia

#### Scenario: Not found anywhere
- **WHEN** no source finds the game
- **THEN** it keeps its executable's icon, and the user can rename it and use **Fetch details**

### Requirement: Artwork sources
Artwork SHALL come from Steam's CDN first, then from SteamGridDB when the user has entered a SteamGridDB API key in Settings, then from fallbacks: the store page's banner for the hero, or the executable's icon.

#### Scenario: No SteamGridDB key
- **WHEN** Steam's CDN has no logo for a game and no SteamGridDB key is set
- **THEN** SteamGridDB is skipped and the fallbacks are used

### Requirement: No API key required
Details and artwork SHALL be fetched from public endpoints without requiring any API key. The SteamGridDB key SHALL be optional.

#### Scenario: Fresh install
- **WHEN** the user adds games without entering any key
- **THEN** details and artwork are still fetched
