// Looks games up on the Steam store (public endpoints, no API key) to fill in their
// details and download icon, logo, hero and cover artwork; also finds the save folder.
import { net } from 'electron'
import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Game, ImageKind } from '@shared/types'
import { IMAGE_FIELD, IMAGE_KINDS } from '@shared/types'
import type { LibraryStore } from './store'
import { extractExeIcon } from './icons'
import { findSaveFolder } from './saves'
import { steamGridDbUrls } from './steamgriddb'
import { lookupRetroMetadata } from './retro'

const STORE = 'https://store.steampowered.com/api'
const STORE_ASSETS = 'https://shared.akamai.steamstatic.com/store_item_assets/'
const CDN = `${STORE_ASSETS}steam/apps`
const COMMUNITY_CDN = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps'
/** Pause between lookups so a big import doesn't trip Steam's rate limit. */
const REQUEST_GAP_MS = 400

export interface GameMetadata {
  /** Undefined for a game found on the wikis instead of Steam. */
  steamAppId?: number
  developer?: string
  publisher?: string
  releaseDate?: string
  description?: string
  genres?: string[]
  achievementsTotal?: number
  /** Where to find each kind of artwork. */
  images: ImageSources
}

async function getJson<T>(url: string): Promise<T> {
  const res = await net.fetch(url)
  if (!res.ok) throw new Error(`Steam returned HTTP ${res.status}`)
  return (await res.json()) as T
}

const normalize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '')

function decodeEntities(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim()
}

/** Steam dates look like "24 Feb, 2017" or "Feb 24, 2017"; anything else (e.g. "Coming soon") is skipped. */
function parseSteamDate(text: string | undefined): string | undefined {
  if (!text) return undefined
  const date = new Date(text.replace(',', ''))
  if (Number.isNaN(date.getTime())) return undefined
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Find a Steam app id from files on disk: steam_appid.txt, or the Steam library's app manifests. */
async function localSteamAppId(exePath: string): Promise<number | undefined> {
  if (!exePath) return undefined
  let dir = dirname(exePath)
  for (let i = 0; i < 4; i++) {
    const text = await fs.readFile(join(dir, 'steam_appid.txt'), 'utf8').catch(() => '')
    const id = parseInt(text.trim(), 10)
    if (id > 0) return id
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }

  const m = /^(.*[\\/]steamapps)[\\/]common[\\/]([^\\/]+)/i.exec(exePath)
  if (!m) return undefined
  const [, steamapps, installDir] = m
  const files = await fs.readdir(steamapps).catch(() => [] as string[])
  for (const file of files) {
    const idMatch = /^appmanifest_(\d+)\.acf$/i.exec(file)
    if (!idMatch) continue
    const text = await fs.readFile(join(steamapps, file), 'utf8').catch(() => '')
    const dirMatch = /"installdir"\s+"([^"]+)"/i.exec(text)
    if (dirMatch && dirMatch[1].toLowerCase() === installDir.toLowerCase()) return Number(idMatch[1])
  }
  return undefined
}

/** Search the store by name and only accept a confident match. */
async function searchSteamAppId(name: string): Promise<number | undefined> {
  const term = name.replace(/[™®©]/g, '').trim()
  if (!term) return undefined
  const data = await getJson<{ items?: { id: number; name: string; type: string }[] }>(
    `${STORE}/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`
  )
  const items = (data.items ?? []).filter((i) => i.type === 'app')
  const want = normalize(term)
  const exact = items.find((i) => normalize(i.name) === want)
  if (exact) return exact.id
  // Otherwise accept the top result only if the names nearly agree (e.g. a missing subtitle or edition).
  const top = items[0]
  if (!top) return undefined
  const got = normalize(top.name)
  const shorter = Math.min(got.length, want.length)
  const longer = Math.max(got.length, want.length)
  if ((got.includes(want) || want.includes(got)) && shorter / longer >= 0.6) return top.id
  return undefined
}

interface AppDetails {
  type?: string
  developers?: string[]
  publishers?: string[]
  short_description?: string
  release_date?: { date?: string }
  genres?: { description: string }[]
  achievements?: { total?: number }
  header_image?: string
  background_raw?: string
}

async function fetchAppDetails(appId: number): Promise<AppDetails | undefined> {
  const data = await getJson<Record<string, { success: boolean; data?: AppDetails }>>(
    `${STORE}/appdetails?appids=${appId}&l=english&cc=US`
  )
  const entry = data[String(appId)]
  return entry?.success ? entry.data : undefined
}

/** The small square icon Steam shows in its library, via the public community-app endpoint. */
async function fetchIconUrl(appId: number): Promise<string | undefined> {
  try {
    const data = await getJson<{ response?: { apps?: { appid: number; icon?: string }[] } }>(
      `https://api.steampowered.com/ICommunityService/GetApps/v1/?appids[0]=${appId}`
    )
    const hash = data.response?.apps?.find((a) => a.appid === appId)?.icon
    return hash ? `${COMMUNITY_CDN}/${appId}/${hash}.jpg` : undefined
  } catch {
    return undefined
  }
}

/**
 * Work out which Steam app a game is. Steam installs are matched exactly from files on disk;
 * everything else is matched by name. With `useStoredId` the id found last time is reused.
 */
export async function resolveAppId(game: Game, useStoredId: boolean): Promise<number | undefined> {
  if (useStoredId && game.steamAppId) return game.steamAppId
  return (await localSteamAppId(game.executablePath)) ?? (await searchSteamAppId(game.name))
}

interface StoreAssets {
  asset_url_format?: string
  library_capsule?: string
  library_capsule_2x?: string
  library_hero?: string
  community_icon?: string
}

/**
 * Current artwork file names from the store's item service (public, no key). Newer games keep their
 * art in hashed folders, so the fixed CDN paths below miss them; these names always point at the live files.
 */
async function fetchStoreAssets(appId: number): Promise<StoreAssets | undefined> {
  const input = {
    ids: [{ appid: appId }],
    context: { language: 'english', country_code: 'US' },
    data_request: { include_assets: true }
  }
  try {
    const data = await getJson<{ response?: { store_items?: { assets?: StoreAssets }[] } }>(
      `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`
    )
    return data.response?.store_items?.[0]?.assets
  } catch {
    return undefined
  }
}

/** Where to look for each kind of artwork, in order: Steam's CDN, then SteamGridDB, then the fallbacks. */
export interface ImageSources {
  appId?: number
  name: string
  steam: Record<ImageKind, string[]>
  fallback: Record<ImageKind, string[]>
}

const noImages = (): Record<ImageKind, string[]> => ({ icon: [], logo: [], hero: [], cover: [] })
const defined = (list: (string | undefined)[]): string[] => list.filter((u): u is string => !!u)

async function steamImageUrls(appId: number): Promise<Record<ImageKind, string[]>> {
  const assets = await fetchStoreAssets(appId)
  const asset = (file?: string): string | undefined =>
    file && assets?.asset_url_format ? STORE_ASSETS + assets.asset_url_format.replace('${FILENAME}', file) : undefined
  const icon = assets?.community_icon ? `${COMMUNITY_CDN}/${appId}/${assets.community_icon}.jpg` : await fetchIconUrl(appId)
  return {
    cover: defined([
      asset(assets?.library_capsule_2x),
      asset(assets?.library_capsule),
      `${CDN}/${appId}/library_600x900_2x.jpg`,
      `${CDN}/${appId}/library_600x900.jpg`
    ]),
    hero: defined([asset(assets?.library_hero), `${CDN}/${appId}/library_hero.jpg`]),
    logo: [`${CDN}/${appId}/logo.png`],
    icon: defined([icon])
  }
}

export async function buildImageSources(name: string, appId?: number, d?: AppDetails): Promise<ImageSources> {
  return {
    appId,
    name,
    steam: appId ? await steamImageUrls(appId) : noImages(),
    // Last resort for the hero: the store page's background or header banner.
    fallback: { ...noImages(), hero: defined([d?.background_raw, d?.header_image]) }
  }
}

/** A game that isn't on Steam: details and cover by name from PCGamingWiki and Wikipedia. */
async function lookupRetro(game: Game): Promise<GameMetadata | undefined> {
  const retro = await lookupRetroMetadata(game.name)
  if (!retro) return undefined
  const images = await buildImageSources(game.name)
  images.fallback.cover = retro.coverUrls
  return { ...retro, steamAppId: undefined, images }
}

export async function lookupMetadata(game: Game, useStoredId: boolean): Promise<GameMetadata | undefined> {
  const appId = await resolveAppId(game, useStoredId)
  const d = appId ? await fetchAppDetails(appId) : undefined
  if (!appId || !d) return lookupRetro(game)
  const commaList = (list?: string[]): string | undefined => (list?.length ? list.join(', ') : undefined)
  return {
    steamAppId: appId,
    developer: commaList(d.developers),
    publisher: commaList(d.publishers),
    releaseDate: parseSteamDate(d.release_date?.date),
    description: d.short_description ? decodeEntities(d.short_description) : undefined,
    genres: d.genres?.map((g) => g.description).filter(Boolean),
    achievementsTotal: d.achievements?.total || undefined,
    images: await buildImageSources(game.name, appId, d)
  }
}

type Image = { data: Buffer; ext: string }

/** Download the first URL that returns an image. */
async function downloadFirstImage(urls: string[], headers?: Record<string, string>): Promise<Image | undefined> {
  for (const url of urls) {
    try {
      const res = await net.fetch(url, { headers })
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !type.startsWith('image/')) continue
      const ext = type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : type.includes('icon') ? '.ico' : '.jpg'
      return { data: Buffer.from(await res.arrayBuffer()), ext }
    } catch {
      /* try the next one */
    }
  }
  return undefined
}

/** Steam's CDN first, then SteamGridDB (only with an API key), then the fallbacks. */
async function downloadImage(kind: ImageKind, sources: ImageSources, gridKey: string | undefined): Promise<Image | undefined> {
  return (
    (await downloadFirstImage(sources.steam[kind])) ??
    (gridKey ? await downloadFirstImage(await steamGridDbUrls(gridKey, kind, sources.appId, sources.name)) : undefined) ??
    (await downloadFirstImage(sources.fallback[kind]))
  )
}

interface ServiceEvents {
  pendingChanged(ids: string[]): void
  libraryChanged(): void
}

/** Runs lookups one at a time in the background and reports which games are waiting. */
export class MetadataService {
  private queue: { id: string; overwrite: boolean; resolve: (found: boolean) => void; reject: (err: unknown) => void }[] = []
  private pending = new Set<string>()
  private working = false

  constructor(
    private store: LibraryStore,
    private events: ServiceEvents
  ) {}

  pendingIds(): string[] {
    return [...this.pending]
  }

  /**
   * Queue a lookup. With overwrite, details found online replace the stored ones;
   * otherwise only empty fields are filled. Images are only added where none is set.
   * Resolves true if the game was found.
   */
  fetch(id: string, overwrite: boolean): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.queue.push({ id, overwrite, resolve, reject })
      this.pending.add(id)
      this.events.pendingChanged(this.pendingIds())
      void this.drain()
    })
  }

  private async drain(): Promise<void> {
    if (this.working) return
    this.working = true
    while (this.queue.length) {
      const job = this.queue.shift()!
      try {
        job.resolve(await this.process(job.id, job.overwrite))
      } catch (err) {
        console.error(`Metadata lookup failed for ${job.id}`, err)
        job.reject(err)
      }
      if (!this.queue.some((j) => j.id === job.id)) this.pending.delete(job.id)
      this.events.pendingChanged(this.pendingIds())
      if (this.queue.length) await new Promise((r) => setTimeout(r, REQUEST_GAP_MS))
    }
    this.working = false
  }

  private async process(id: string, overwrite: boolean): Promise<boolean> {
    try {
      return await this.lookupAndApply(id, overwrite)
    } finally {
      // Steam's icon is preferred; a game Steam doesn't know (or no network) gets its executable's icon.
      await this.useExeIconIfNone(id)
    }
  }

  private async useExeIconIfNone(id: string): Promise<void> {
    const game = this.store.get(id)
    if (!game || game.iconImage || !game.executablePath) return
    const data = await extractExeIcon(game.executablePath)
    if (data && this.store.get(id) && !this.store.get(id)!.iconImage) {
      this.store.setImageData(id, 'icon', data, '.png')
      this.events.libraryChanged()
    }
  }

  private async lookupAndApply(id: string, overwrite: boolean): Promise<boolean> {
    const game = this.store.get(id)
    if (!game) return false
    // A manual refresh re-matches the game, so renaming it fixes a wrong match.
    const meta = await lookupMetadata(game, !overwrite)
    if (meta) {
      this.store.applyMetadata(id, meta, overwrite)
      this.events.libraryChanged()
    }
    // A game Steam doesn't know can still get artwork from SteamGridDB by its name.
    const gridKey = this.gridKey()
    if (!meta && !gridKey) return false
    await this.fillMissingImages(id, meta?.images ?? (await buildImageSources(game.name)), gridKey)
    if (!meta) return false

    const latest = this.store.get(id)
    if (latest && !latest.saveFolder) {
      const folder = await findSaveFolder(latest).catch(() => undefined)
      if (folder && this.store.get(id)) {
        this.store.update(id, { saveFolder: folder })
        this.events.libraryChanged()
      }
    }
    return true
  }

  private gridKey(): string | undefined {
    return this.store.getSettings().steamGridDbKey || undefined
  }

  private async fillMissingImages(id: string, sources: ImageSources, gridKey: string | undefined): Promise<void> {
    for (const kind of IMAGE_KINDS) {
      const current = this.store.get(id)
      if (!current || current[IMAGE_FIELD[kind]]) continue
      const image = await downloadImage(kind, sources, gridKey)
      if (image && this.store.get(id)) {
        this.store.setImageData(id, kind, image.data, image.ext)
        this.events.libraryChanged()
      }
    }
  }

  /** Look up artwork for every game that is missing some, keeping the images it already has. */
  async fillMissingArtwork(): Promise<void> {
    const missing = this.store.list().filter((g) => IMAGE_KINDS.some((k) => !g[IMAGE_FIELD[k]]))
    for (const game of missing) await this.fetch(game.id, false).catch(() => false)
  }

  /** Download one image again, replacing the current one. Resolves false if none was found. */
  async fetchImage(id: string, kind: ImageKind): Promise<boolean> {
    const game = this.store.get(id)
    if (!game) return false
    const appId = await resolveAppId(game, true).catch(() => undefined)
    const details = appId ? await fetchAppDetails(appId).catch(() => undefined) : undefined
    const sources =
      appId && details
        ? await buildImageSources(game.name, appId, details)
        : ((await lookupRetro(game).catch(() => undefined))?.images ?? (await buildImageSources(game.name)))
    let image = await downloadImage(kind, sources, this.gridKey())
    // Nothing online: fall back to the icon inside the game's executable.
    if (!image && kind === 'icon' && game.executablePath) {
      const data = await extractExeIcon(game.executablePath)
      if (data) image = { data, ext: '.png' }
    }
    if (!image || !this.store.get(id)) return false
    this.store.setImageData(id, kind, image.data, image.ext)
    this.events.libraryChanged()
    return true
  }

  /** Look the save folder up online. Resolves false if no existing folder was found. */
  async findSave(id: string): Promise<boolean> {
    const game = this.store.get(id)
    if (!game) return false
    if (!game.steamAppId) {
      const appId = await resolveAppId(game, true).catch(() => undefined)
      if (appId) game.steamAppId = appId
    }
    const folder = await findSaveFolder(game)
    if (!folder || !this.store.get(id)) return false
    this.store.update(id, { saveFolder: folder })
    this.events.libraryChanged()
    return true
  }
}
