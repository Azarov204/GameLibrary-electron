// Persists the library and settings as a JSON file in the user's app-data folder.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Collection, EditableGameFields, Game, ImageKind, NewGameInput, Settings } from '@shared/types'
import { CARD_SIZES, IMAGE_FIELD, IMAGE_KINDS, isPlatformId } from '@shared/types'
import type { GameMetadata } from './metadata'

interface LibraryFile {
  version: 1
  games: Game[]
  collections: Collection[]
  settings: Settings
}

const MAX_COLLECTION_NAME = 60

/** Sortable local timestamp for file names, e.g. 20261216-151530-123. */
function stamp(): string {
  const d = new Date()
  const p = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`
}

const normalizePath = (p: string): string =>
  process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p)

function optionalText(value: unknown, max = 200): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().slice(0, max)
  return trimmed || undefined
}

const BACKUP_INTERVAL_MS = 15 * 60 * 1000
const BACKUPS_TO_KEEP = 20

/** Synchronous sleep, only used to wait out a briefly locked file at startup. */
const sleepSync = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/**
 * Rules that keep the library from being lost:
 * - A file that can't be *read* (e.g. briefly locked by antivirus) is never treated as empty:
 *   startup retries, then fails loudly instead of starting with a blank library.
 * - A file that can't be *parsed* is copied aside before anything is written over it.
 * - Before every read or change, the file is re-read if something else modified it,
 *   so a stale in-memory copy never overwrites newer data.
 * - The previous file is copied to backups/ regularly and before any save that removes games.
 */
export class LibraryStore {
  readonly file: string
  readonly imagesDir: string
  readonly backupsDir: string
  private data: LibraryFile
  private defaults: Settings
  /** mtime of library.json when this process last read or wrote it. */
  private knownMtime = 0
  /** Number of games in library.json as last read or written. */
  private gamesOnDisk = 0
  private lastBackupAt = 0
  /** Set when library.json could not be parsed: its images are kept so it can be restored. */
  private loadFailed = false

  constructor(baseDir: string, defaultSettings: Settings) {
    this.file = join(baseDir, 'library.json')
    this.imagesDir = join(baseDir, 'images')
    this.backupsDir = join(baseDir, 'backups')
    this.defaults = defaultSettings
    mkdirSync(this.imagesDir, { recursive: true })
    mkdirSync(this.backupsDir, { recursive: true })
    this.data = this.load()
    if (!this.loadFailed) this.removeUnusedImages()
  }

  /** Delete image files that no game refers to (e.g. left behind by an interrupted add). */
  private removeUnusedImages(): void {
    const used = new Set(this.data.games.flatMap((g) => IMAGE_KINDS.map((k) => g[IMAGE_FIELD[k]])).filter(Boolean))
    for (const file of readdirSync(this.imagesDir)) {
      if (!used.has(file)) this.deleteImage(file)
    }
  }

  /** Read library.json, or null if it doesn't exist. Retries briefly if the file is locked. */
  private readText(): string | null {
    for (let attempt = 0; ; attempt++) {
      try {
        return readFileSync(this.file, 'utf8')
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code
        if (code === 'ENOENT') return null
        if (attempt >= 10) {
          throw new Error(`Could not read your library file (${code ?? 'unknown error'}):\n${this.file}`)
        }
        sleepSync(200)
      }
    }
  }

  private parse(text: string): LibraryFile {
    const parsed = JSON.parse(text.replace(/^﻿/, '')) as Partial<LibraryFile>
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.games)) throw new Error('Not a library file')
    const games = parsed.games
    for (const g of games) {
      // Launchers that were removed from the list fall back to "Other".
      if (!isPlatformId(g.platform)) g.platform = 'other'
      // Save folders are no longer tracked.
      delete (g as Game & { saveFolder?: string }).saveFolder
    }
    const gameIds = new Set(games.map((g) => g.id))
    const collections = (Array.isArray(parsed.collections) ? parsed.collections : [])
      .filter((c): c is Collection => !!c && typeof c.id === 'string' && typeof c.name === 'string')
      .map((c) => ({ ...c, gameIds: Array.isArray(c.gameIds) ? c.gameIds.filter((id) => gameIds.has(id)) : [] }))
    return { version: 1, games, collections, settings: { ...this.defaults, ...parsed.settings } }
  }

  private load(): LibraryFile {
    const empty: LibraryFile = { version: 1, games: [], collections: [], settings: { ...this.defaults } }
    const text = this.readText() // throws rather than pretending the library is empty
    if (text === null) return empty
    try {
      const data = this.parse(text)
      this.knownMtime = this.mtime()
      this.gamesOnDisk = data.games.length
      return data
    } catch (err) {
      // Unparseable: keep a copy before anything can overwrite it, then start fresh.
      this.loadFailed = true
      const copy = join(this.backupsDir, `library-corrupt-${stamp()}.json`)
      writeFileSync(copy, text, 'utf8')
      console.error(`Library file could not be parsed; a copy was saved to ${copy}`, err)
      return empty
    }
  }

  private mtime(): number {
    try {
      return statSync(this.file).mtimeMs
    } catch {
      return 0
    }
  }

  /** Pick up changes another process made to library.json since we last touched it. */
  private sync(): void {
    const current = this.mtime()
    if (current === 0 || current === this.knownMtime) return
    try {
      const text = this.readText()
      if (text === null) return
      this.data = this.parse(text)
      this.knownMtime = current
      this.gamesOnDisk = this.data.games.length
    } catch (err) {
      // Keep the unreadable version before the next save replaces it with the copy in memory.
      this.knownMtime = current
      try {
        copyFileSync(this.file, join(this.backupsDir, `library-${stamp()}-unreadable.json`))
      } catch {
        /* nothing more we can do */
      }
      console.error('Library file changed on disk but could not be re-read; a copy was saved to backups', err)
    }
  }

  private backup(reason: string): void {
    if (!existsSync(this.file)) return
    copyFileSync(this.file, join(this.backupsDir, `library-${stamp()}-${reason}.json`))
    this.lastBackupAt = Date.now()
    const old = readdirSync(this.backupsDir)
      .filter((f) => /^library-\d/.test(f))
      .sort()
      .reverse()
      .slice(BACKUPS_TO_KEEP)
    for (const f of old) unlinkSync(join(this.backupsDir, f))
  }

  private save(): void {
    if (this.data.games.length < this.gamesOnDisk) this.backup('before-removal')
    else if (Date.now() - this.lastBackupAt > BACKUP_INTERVAL_MS) this.backup('auto')
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8')
    renameSync(tmp, this.file)
    this.knownMtime = this.mtime()
    this.gamesOnDisk = this.data.games.length
  }

  list(): Game[] {
    this.sync()
    return structuredClone(this.data.games)
  }

  get(id: string): Game | undefined {
    this.sync()
    const game = this.data.games.find((g) => g.id === id)
    return game && structuredClone(game)
  }

  /** Every change starts here, so it always applies to the latest data on disk. */
  private mustFind(id: string): Game {
    this.sync()
    const game = this.data.games.find((g) => g.id === id)
    if (!game) throw new Error('Game not found.')
    return game
  }

  private find(id: string): Game | undefined {
    this.sync()
    return this.data.games.find((g) => g.id === id)
  }

  hasExecutable(path: string): boolean {
    this.sync()
    const target = normalizePath(path)
    return this.data.games.some((g) => !!g.executablePath && normalizePath(g.executablePath) === target)
  }

  insert(input: NewGameInput & { id: string; iconImage?: string }): Game {
    this.sync()
    const game: Game = {
      id: input.id,
      name: input.name.trim().slice(0, 200) || 'Untitled game',
      platform: input.platform,
      executablePath: input.executablePath,
      iconImage: input.iconImage,
      playTimeSeconds: 0,
      addedAt: new Date().toISOString()
    }
    this.data.games.push(game)
    this.save()
    return structuredClone(game)
  }

  update(id: string, patch: Partial<EditableGameFields>): Game {
    const game = this.mustFind(id)
    if ('name' in patch) game.name = optionalText(patch.name) ?? game.name
    if ('platform' in patch && isPlatformId(patch.platform)) game.platform = patch.platform
    if ('favorite' in patch) game.favorite = patch.favorite === true ? true : undefined
    if ('executablePath' in patch) {
      const exe = optionalText(patch.executablePath, 1000) ?? ''
      const target = exe && normalizePath(exe)
      if (target && this.data.games.some((g) => g.id !== id && g.executablePath && normalizePath(g.executablePath) === target)) {
        throw new Error('Another game in your library already uses that executable.')
      }
      game.executablePath = exe
    }
    this.save()
    return structuredClone(game)
  }

  /** Store details found online. Without overwrite, only empty fields are filled. */
  applyMetadata(id: string, meta: GameMetadata, overwrite: boolean): void {
    const game = this.find(id)
    if (!game) return
    const take = <K extends 'developer' | 'publisher' | 'releaseDate' | 'description' | 'genres'>(key: K): void => {
      const value = meta[key] as Game[K]
      if (value !== undefined && (overwrite || game[key] === undefined)) game[key] = value
    }
    // A re-match (overwrite) that lands off Steam clears a wrong Steam id; a fill-in keeps it.
    if (meta.steamAppId !== undefined || overwrite) game.steamAppId = meta.steamAppId
    take('developer')
    take('publisher')
    take('releaseDate')
    take('description')
    take('genres')
    if (meta.achievementsTotal && (overwrite || !game.achievements)) {
      const unlocked = game.achievements?.unlocked
      game.achievements = {
        total: meta.achievementsTotal,
        unlocked: unlocked === undefined ? undefined : Math.min(unlocked, meta.achievementsTotal)
      }
    }
    this.save()
  }

  remove(id: string): void {
    this.removeMany([id])
  }

  /** Remove several games with a single save (and so a single 'before-removal' backup). */
  removeMany(ids: string[]): void {
    this.sync()
    const doomed = new Set(ids)
    const removed = this.data.games.filter((g) => doomed.has(g.id))
    if (!removed.length) throw new Error('Those games are no longer in the library.')
    this.data.games = this.data.games.filter((g) => !doomed.has(g.id))
    for (const c of this.data.collections) c.gameIds = c.gameIds.filter((id) => !doomed.has(id))
    // Save first: the backup taken by save() still lists the removed games and their images' names.
    this.save()
    for (const game of removed) for (const kind of IMAGE_KINDS) this.deleteImage(game[IMAGE_FIELD[kind]])
  }

  // ---------- Collections ----------

  listCollections(): Collection[] {
    this.sync()
    return structuredClone(this.data.collections)
  }

  private cleanCollectionName(name: unknown, exceptId?: string): string {
    const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, MAX_COLLECTION_NAME) : ''
    if (!clean) throw new Error('Give the collection a name.')
    const taken = this.data.collections.some((c) => c.id !== exceptId && c.name.toLowerCase() === clean.toLowerCase())
    if (taken) throw new Error(`There is already a collection called "${clean}".`)
    return clean
  }

  private mustFindCollection(id: string): Collection {
    const c = this.data.collections.find((x) => x.id === id)
    if (!c) throw new Error('That collection no longer exists.')
    return c
  }

  createCollection(name: unknown, gameIds: string[] = []): Collection {
    this.sync()
    const known = new Set(this.data.games.map((g) => g.id))
    const collection: Collection = {
      id: randomUUID(),
      name: this.cleanCollectionName(name),
      gameIds: [...new Set(gameIds)].filter((id) => known.has(id)),
      createdAt: new Date().toISOString()
    }
    this.data.collections.push(collection)
    this.save()
    return structuredClone(collection)
  }

  renameCollection(id: string, name: unknown): Collection {
    this.sync()
    const c = this.mustFindCollection(id)
    c.name = this.cleanCollectionName(name, id)
    this.save()
    return structuredClone(c)
  }

  deleteCollection(id: string): void {
    this.sync()
    this.mustFindCollection(id)
    this.data.collections = this.data.collections.filter((c) => c.id !== id)
    this.save()
  }

  /** Put a game in exactly these collections (and take it out of all others). */
  setGameCollections(gameId: string, collectionIds: string[]): void {
    this.sync()
    this.mustFind(gameId)
    const wanted = new Set(collectionIds)
    for (const c of this.data.collections) {
      const has = c.gameIds.includes(gameId)
      if (wanted.has(c.id) && !has) c.gameIds.push(gameId)
      else if (!wanted.has(c.id) && has) c.gameIds = c.gameIds.filter((id) => id !== gameId)
    }
    this.save()
  }

  /** Copy library.json to the backups folder now. */
  backupNow(): void {
    this.sync()
    this.backup('manual')
  }

  backupStatus(): { count: number; last?: string } {
    const files = readdirSync(this.backupsDir)
      .filter((f) => /^library-\d.*\.json$/.test(f))
      .sort()
    const last = files.length ? statSync(join(this.backupsDir, files[files.length - 1])).mtime.toISOString() : undefined
    return { count: files.length, last }
  }

  setImage(id: string, kind: ImageKind, sourcePath: string): Game {
    const ext = extname(sourcePath).toLowerCase() || '.png'
    return this.storeImage(id, kind, ext, (dest) => copyFileSync(sourcePath, dest))
  }

  setImageData(id: string, kind: ImageKind, data: Buffer, ext: string): Game {
    return this.storeImage(id, kind, ext, (dest) => writeFileSync(dest, data))
  }

  private storeImage(id: string, kind: ImageKind, ext: string, write: (dest: string) => void): Game {
    const game = this.mustFind(id)
    const file = `${id}-${kind}-${Date.now()}${ext}`
    write(join(this.imagesDir, file))
    const key = IMAGE_FIELD[kind]
    this.deleteImage(game[key])
    game[key] = file
    this.save()
    return structuredClone(game)
  }

  clearImage(id: string, kind: ImageKind): Game {
    const game = this.mustFind(id)
    const key = IMAGE_FIELD[kind]
    this.deleteImage(game[key])
    game[key] = undefined
    this.save()
    return structuredClone(game)
  }

  private deleteImage(file: string | undefined): void {
    if (!file) return
    try {
      unlinkSync(join(this.imagesDir, file))
    } catch {
      /* already gone */
    }
  }

  recordLaunch(id: string): void {
    const game = this.find(id)
    if (!game) return
    game.lastPlayed = new Date().toISOString()
    this.save()
  }

  addPlayTime(id: string, seconds: number): void {
    const game = this.find(id)
    if (!game || seconds <= 0) return
    game.playTimeSeconds = (game.playTimeSeconds || 0) + Math.round(seconds)
    this.save()
  }

  getSettings(): Settings {
    this.sync()
    return { ...this.data.settings }
  }

  setSettings(patch: Partial<Settings>): Settings {
    this.sync()
    if (patch.theme === 'light' || patch.theme === 'dark') this.data.settings.theme = patch.theme
    const s = this.data.settings
    if (patch.cardSize && (CARD_SIZES as readonly string[]).includes(patch.cardSize)) s.cardSize = patch.cardSize
    if (typeof patch.minimizeOnLaunch === 'boolean') s.minimizeOnLaunch = patch.minimizeOnLaunch
    if (typeof patch.fetchOnAdd === 'boolean') s.fetchOnAdd = patch.fetchOnAdd
    if (typeof patch.autoUpdate === 'boolean') s.autoUpdate = patch.autoUpdate
    if (typeof patch.gamesFolder === 'string') {
      if (patch.gamesFolder) s.gamesFolder = resolve(patch.gamesFolder)
      else delete s.gamesFolder
    }
    if (typeof patch.steamGridDbKey === 'string') {
      const key = patch.steamGridDbKey.trim().slice(0, 200)
      if (key) this.data.settings.steamGridDbKey = key
      else delete this.data.settings.steamGridDbKey
    }
    this.save()
    return this.getSettings()
  }

  /** Main-process only: records which artwork refill has run. */
  setArtworkVersion(version: number): void {
    this.sync()
    this.data.settings.artworkVersion = version
    this.save()
  }
}
