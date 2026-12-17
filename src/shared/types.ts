// Types and constants shared by the main process, preload script and renderer.

/** Alphabetical by label, with Other last. Every launcher list in the UI uses this order. */
export const PLATFORMS = [
  { id: 'amazon', label: 'Amazon Games' },
  { id: 'battlenet', label: 'Battle.net' },
  { id: 'ea', label: 'EA App' },
  { id: 'epic', label: 'Epic Games' },
  { id: 'gog', label: 'GOG' },
  { id: 'riot', label: 'Riot Client' },
  { id: 'rockstar', label: 'Rockstar Games' },
  { id: 'steam', label: 'Steam' },
  { id: 'torrent', label: 'Torrent' },
  { id: 'ubisoft', label: 'Ubisoft Connect' },
  { id: 'xbox', label: 'Xbox' },
  { id: 'other', label: 'Other' }
] as const

export type PlatformId = (typeof PLATFORMS)[number]['id']

export const PLATFORM_IDS: readonly PlatformId[] = PLATFORMS.map((p) => p.id)

export function platformLabel(id: PlatformId): string {
  return PLATFORMS.find((p) => p.id === id)?.label ?? id
}

export function isPlatformId(value: unknown): value is PlatformId {
  return typeof value === 'string' && (PLATFORM_IDS as readonly string[]).includes(value)
}

export interface Achievements {
  /** Unknown unless the user enters it. */
  unlocked?: number
  total: number
}

export interface Game {
  id: string
  name: string
  platform: PlatformId
  /** Empty when the user cleared it. */
  executablePath: string
  favorite?: boolean
  /** File names inside the app's image store (served via the image protocol). */
  coverImage?: string
  heroImage?: string
  iconImage?: string
  logoImage?: string
  developer?: string
  publisher?: string
  /** yyyy-mm-dd */
  releaseDate?: string
  description?: string
  genres?: string[]
  achievements?: Achievements
  /** Steam store app id used for metadata and artwork lookups. */
  steamAppId?: number
  playTimeSeconds: number
  /** ISO timestamp */
  lastPlayed?: string
  /** ISO timestamp */
  addedAt: string
}

/** A user-made group of games. A game can be in any number of collections. */
export interface Collection {
  id: string
  name: string
  /** In the order they were added. */
  gameIds: string[]
  /** ISO timestamp */
  createdAt: string
}

/** What the user may change. Details like developer or release date come from the online source only. */
export type EditableGameFields = Pick<Game, 'name' | 'platform' | 'favorite' | 'executablePath'>

export interface GameCandidate {
  executablePath: string
  suggestedName: string
  platform: PlatformId
  /** 0-100: how likely this executable is the game itself. */
  confidence: number
  /** True for the best match in each game folder. */
  recommended: boolean
  reasons: string[]
  alreadyInLibrary: boolean
}

export interface ScanResult {
  root: string
  candidates: GameCandidate[]
  filesScanned: number
  truncated: boolean
}

export interface NewGameInput {
  name: string
  platform: PlatformId
  executablePath: string
}

export type ThemeMode = 'light' | 'dark'

export const CARD_SIZES = ['small', 'medium', 'large'] as const
export type CardSize = (typeof CARD_SIZES)[number]

export interface Settings {
  theme: ThemeMode
  /** Size of the cards in the library grid. */
  cardSize?: CardSize
  /** Where Add games starts browsing, e.g. the folder games are downloaded or installed to. */
  gamesFolder?: string
  /** Minimize Game Library when a game starts. */
  minimizeOnLaunch?: boolean
  /** Look up details, artwork and save folders when games are added (default on). */
  fetchOnAdd?: boolean
  /** Check GitHub Releases for new versions at startup and every few hours (default on). */
  autoUpdate?: boolean
  /** Optional personal SteamGridDB API key, the second source for artwork after Steam. */
  steamGridDbKey?: string
  /** Set once games added before logos, Steam icons and save folders existed have been looked up again. */
  artworkUpgraded?: boolean
  /** Which artwork-source update existing games were last refilled for (main process only). */
  artworkVersion?: number
}

export const IMAGE_KINDS = ['icon', 'logo', 'hero', 'cover'] as const
export type ImageKind = (typeof IMAGE_KINDS)[number]

export const IMAGE_FIELD = {
  icon: 'iconImage',
  logo: 'logoImage',
  hero: 'heroImage',
  cover: 'coverImage'
} as const satisfies Record<ImageKind, keyof Game>

export type WindowAction = 'minimize' | 'maximize' | 'close'

export interface AppInfo {
  version: string
  electron: string
  dataFolder: string
  backupCount: number
  lastBackup?: string
}

export type DataFolder = 'data' | 'backups'

/**
 * - disabled: a development build, which never checks
 * - available: a newer version exists; builds that update themselves move on to downloading
 * - ready: downloaded, waiting for Restart to update (or installed when the app quits)
 */
export type UpdateStatus = 'disabled' | 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'ready' | 'error'

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  /** True for builds that download and install updates themselves: the Windows installer and the Linux AppImage. */
  canSelfUpdate: boolean
  /** The newer version, once one is found. */
  version?: string
  /** Download progress, 0-100. */
  percent?: number
  error?: string
  /** ISO timestamp of the last finished check. */
  checkedAt?: string
  /** The newer version's release page, or the releases list. */
  releaseUrl: string
}

export interface LaunchError {
  gameId: string
  message: string
}

/** The API exposed to the renderer as `window.api`. */
export interface LibraryApi {
  platform: string
  listGames(): Promise<Game[]>
  addGames(inputs: NewGameInput[]): Promise<Game[]>
  updateGame(id: string, patch: Partial<EditableGameFields>): Promise<Game>
  removeGame(id: string): Promise<void>
  /** Remove several games at once (one backup is taken first). */
  removeGames(ids: string[]): Promise<void>
  listCollections(): Promise<Collection[]>
  /** Rejects if the name is empty or already used. */
  createCollection(name: string, gameIds?: string[]): Promise<Collection>
  renameCollection(id: string, name: string): Promise<Collection>
  deleteCollection(id: string): Promise<void>
  /** Put a game in exactly these collections. */
  setGameCollections(gameId: string, collectionIds: string[]): Promise<void>
  onCollectionsChanged(cb: (collections: Collection[]) => void): () => void
  /** Look up artwork again for every game that is missing some. */
  fillMissingArtwork(): Promise<void>
  getAppInfo(): Promise<AppInfo>
  openDataFolder(which: DataFolder): Promise<void>
  /** Copy library.json to the backups folder now. */
  backupNow(): Promise<AppInfo>
  /** Opens a file picker; resolves null if the user cancelled. */
  setGameImage(id: string, kind: ImageKind): Promise<Game | null>
  clearGameImage(id: string, kind: ImageKind): Promise<Game>
  /** Download the image again from the online source, replacing the current one. Rejects if none is found. */
  fetchGameImage(id: string, kind: ImageKind): Promise<Game>
  /** Opens in the folder of `current` when given, otherwise in the games folder from Settings. */
  pickExecutable(current?: string): Promise<string | null>
  /** With forGames, browsing starts in the games folder from Settings. */
  pickFolder(title?: string, forGames?: boolean): Promise<string | null>
  inspectExecutable(path: string): Promise<GameCandidate>
  scanFolder(path: string): Promise<ScanResult>
  launchGame(id: string): Promise<void>
  stopGame(id: string): Promise<void>
  getRunningGames(): Promise<string[]>
  showInFolder(id: string): Promise<void>
  /** Look the game up online again, replacing its details. Rejects if no match is found. */
  refreshMetadata(id: string): Promise<Game>
  getMetadataPending(): Promise<string[]>
  onMetadataPending(cb: (ids: string[]) => void): () => void
  getSettings(): Promise<Settings>
  /** Opens SteamGridDB's API key page in the default browser. */
  openSteamGridDbKeyPage(): void
  setSettings(patch: Partial<Settings>): Promise<Settings>
  getUpdateState(): Promise<UpdateState>
  checkForUpdates(): Promise<UpdateState>
  /** Restart now and install the downloaded update. */
  installUpdate(): void
  /** Open the newer version's release page in the browser. */
  openReleasePage(): void
  onUpdateState(cb: (state: UpdateState) => void): () => void
  windowControl(action: WindowAction): void
  onLibraryChanged(cb: (games: Game[]) => void): () => void
  onRunningChanged(cb: (ids: string[]) => void): () => void
  onLaunchError(cb: (err: LaunchError) => void): () => void
}

export const IMAGE_PROTOCOL = 'gamelib-img'

export function imageUrl(file: string): string {
  return `${IMAGE_PROTOCOL}://img/${encodeURIComponent(file)}`
}
