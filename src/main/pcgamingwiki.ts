// PCGamingWiki's public MediaWiki API (no key). Used for save folders and, for games
// that aren't on Steam, for details and box art.
import { net } from 'electron'

const API = 'https://www.pcgamingwiki.com/w/api.php'

export async function wikiJson<T>(params: Record<string, string>): Promise<T> {
  const url = `${API}?${new URLSearchParams({ ...params, format: 'json' })}`
  const res = await net.fetch(url)
  if (!res.ok) throw new Error(`PCGamingWiki returned HTTP ${res.status}`)
  return (await res.json()) as T
}

export const normalizeTitle = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '')

/** True when two game names are the same apart from punctuation, or one adds a short subtitle or edition. */
export function namesAgree(a: string, b: string): boolean {
  const x = normalizeTitle(a)
  const y = normalizeTitle(b)
  if (!x || !y) return false
  if (x === y) return true
  const shorter = Math.min(x.length, y.length)
  const longer = Math.max(x.length, y.length)
  return (x.includes(y) || y.includes(x)) && shorter / longer >= 0.75
}

export async function pageText(title: string): Promise<string | undefined> {
  const data = await wikiJson<{ parse?: { wikitext?: { '*': string } } }>({
    action: 'parse',
    page: title,
    prop: 'wikitext',
    redirects: '1'
  })
  return data.parse?.wikitext?.['*']
}

export interface WikiPage {
  title: string
  text: string
}

/**
 * Find a game's page by name. With a Steam app id, only the page listing that id is accepted;
 * otherwise an exact name match is preferred, then a close one.
 */
export async function findGamePage(name: string, steamAppId?: number): Promise<WikiPage | undefined> {
  const search = await wikiJson<[string, string[]]>({ action: 'opensearch', search: name, limit: '5' })
  const titles = search[1] ?? []
  const ordered = [
    ...titles.filter((t) => normalizeTitle(t) === normalizeTitle(name)),
    ...titles.filter((t) => normalizeTitle(t) !== normalizeTitle(name) && namesAgree(t, name))
  ]
  for (const title of steamAppId ? titles : ordered) {
    const text = await pageText(title)
    if (!text || !/\{\{Infobox game/i.test(text)) continue
    if (steamAppId) {
      const ids = /\|\s*steam appid\s*=\s*([\d,\s]+)/i.exec(text)?.[1]?.split(/[,\s]+/).map(Number) ?? []
      if (ids.includes(steamAppId)) return { title, text }
      continue
    }
    return { title, text }
  }
  return undefined
}

/** Full URL of an uploaded file, e.g. a cover named in the infobox. */
export async function fileUrl(fileName: string): Promise<string | undefined> {
  const data = await wikiJson<{ query?: { pages?: Record<string, { imageinfo?: { url?: string }[] }> } }>({
    action: 'query',
    titles: `File:${fileName}`,
    prop: 'imageinfo',
    iiprop: 'url'
  })
  const page = Object.values(data.query?.pages ?? {})[0]
  return page?.imageinfo?.[0]?.url
}
