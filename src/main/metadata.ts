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

const STORE = 'https://store.steampowered.com/api'
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps'
const COMMUNITY_CDN = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps'
/** Pause between lookups so a big import doesn't trip Steam's rate limit. */
const REQUEST_GAP_MS = 400

export interface GameMetadata {
  steamAppId: number
  developer?: string
  publisher?: string
  releaseDate?: string
  description?: string
  genres?: string[]
  achievementsTotal?: number
  /** Candidate URLs for each kind of artwork, best first. */
  images: Record<ImageKind, string[]>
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

async function imageUrls(appId: number, d?: AppDetails): Promise<Record<ImageKind, string[]>> {
  const icon = await fetchIconUrl(appId)
  return {
    hero: [`${CDN}/${appId}/library_hero.jpg`, d?.background_raw, d?.header_image].filter((u): u is string => !!u),
    cover: [`${CDN}/${appId}/library_600x900_2x.jpg`, `${CDN}/${appId}/library_600x900.jpg`],
    logo: [`${CDN}/${appId}/logo.png`],
    icon: icon ? [icon] : []
  }
}

export async function lookupMetadata(game: Game, useStoredId: boolean): Promise<GameMetadata | undefined> {
  const appId = await resolveAppId(game, useStoredId)
  if (!appId) return undefined
  const d = await fetchAppDetails(appId)
  if (!d) return undefined
  const commaList = (list?: string[]): string | undefined => (list?.length ? list.join(', ') : undefined)
  return {
    steamAppId: appId,
    developer: commaList(d.developers),
    publisher: commaList(d.publishers),
    releaseDate: parseSteamDate(d.release_date?.date),
    description: d.short_description ? decodeEntities(d.short_description) : undefined,
    genres: d.genres?.map((g) => g.description).filter(Boolean),
    achievementsTotal: d.achievements?.total || undefined,
    images: await imageUrls(appId, d)
  }
}

/** Download the first URL that returns an image. */
async function downloadFirstImage(urls: string[]): Promise<{ data: Buffer; ext: string } | undefined> {
  for (const url of urls) {
    try {
      const res = await net.fetch(url)
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !type.startsWith('image/')) continue
      const ext = type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : '.jpg'
      return { data: Buffer.from(await res.arrayBuffer()), ext }
    } catch {
      /* try the next one */
    }
  }
  return undefined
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
    if (!meta) return false

    this.store.applyMetadata(id, meta, overwrite)
    this.events.libraryChanged()

    for (const kind of IMAGE_KINDS) {
      const current = this.store.get(id)
      if (!current || current[IMAGE_FIELD[kind]]) continue
      const image = await downloadFirstImage(meta.images[kind])
      if (image && this.store.get(id)) {
        this.store.setImageData(id, kind, image.data, image.ext)
        this.events.libraryChanged()
      }
    }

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

  /**
   * One-time upgrade for games added before logos, Steam icons and save folders were fetched:
   * swap the executable icon for Steam's, then fill in whatever is missing.
   */
  async upgradeArtwork(): Promise<void> {
    for (const game of this.store.list()) {
      await this.fetchImage(game.id, 'icon').catch(() => false)
      await this.fetch(game.id, false).catch(() => false)
    }
  }

  /** Download one image again, replacing the current one. Resolves false if none was found. */
  async fetchImage(id: string, kind: ImageKind): Promise<boolean> {
    const game = this.store.get(id)
    if (!game) return false
    const appId = await resolveAppId(game, true)
    let image = appId ? await downloadFirstImage((await imageUrls(appId, await fetchAppDetails(appId).catch(() => undefined)))[kind]) : undefined
    // No Steam icon: fall back to the icon inside the game's executable.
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
