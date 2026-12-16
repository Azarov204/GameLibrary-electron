// Types and constants shared by the main process, preload script and renderer.

export const PLATFORMS = [
  { id: 'steam', label: 'Steam' },
  { id: 'epic', label: 'Epic Games' },
  { id: 'gog', label: 'GOG' },
  { id: 'ea', label: 'EA App' },
  { id: 'ubisoft', label: 'Ubisoft Connect' },
  { id: 'battlenet', label: 'Battle.net' },
  { id: 'xbox', label: 'Xbox' },
  { id: 'torrent', label: 'Torrent' },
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
  /** Folder holding the game's save files, found online or set by the user. */
  saveFolder?: string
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

/** What the user may change. Details like developer or release date come from the online source only. */
export type EditableGameFields = Pick<Game, 'name' | 'platform' | 'favorite' | 'executablePath' | 'saveFolder'>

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

export interface Settings {
  theme: ThemeMode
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
  /** Opens a file picker; resolves null if the user cancelled. */
  setGameImage(id: string, kind: ImageKind): Promise<Game | null>
  clearGameImage(id: string, kind: ImageKind): Promise<Game>
  /** Download the image again from the online source, replacing the current one. Rejects if none is found. */
  fetchGameImage(id: string, kind: ImageKind): Promise<Game>
  pickExecutable(): Promise<string | null>
  pickFolder(title?: string): Promise<string | null>
  inspectExecutable(path: string): Promise<GameCandidate>
  scanFolder(path: string): Promise<ScanResult>
  launchGame(id: string): Promise<void>
  stopGame(id: string): Promise<void>
  getRunningGames(): Promise<string[]>
  showInFolder(id: string): Promise<void>
  openSaveFolder(id: string): Promise<void>
  /** Look the save folder up online and check it exists. Rejects if it can't be found. */
  findSaveFolder(id: string): Promise<Game>
  /** Look the game up online again, replacing its details. Rejects if no match is found. */
  refreshMetadata(id: string): Promise<Game>
  getMetadataPending(): Promise<string[]>
  onMetadataPending(cb: (ids: string[]) => void): () => void
  getSettings(): Promise<Settings>
  /** Opens SteamGridDB's API key page in the default browser. */
  openSteamGridDbKeyPage(): void
  setSettings(patch: Partial<Settings>): Promise<Settings>
  windowControl(action: WindowAction): void
  onLibraryChanged(cb: (games: Game[]) => void): () => void
  onRunningChanged(cb: (ids: string[]) => void): () => void
  onLaunchError(cb: (err: LaunchError) => void): () => void
}

export const IMAGE_PROTOCOL = 'gamelib-img'

export function imageUrl(file: string): string {
  return `${IMAGE_PROTOCOL}://img/${encodeURIComponent(file)}`
}
