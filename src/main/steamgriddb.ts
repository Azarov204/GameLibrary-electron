// SteamGridDB artwork, the second source after Steam's CDN. Its API needs a free personal key
// (steamgriddb.com > Preferences > API), so it is only used once the user has entered one in Options.
import { net } from 'electron'
import type { ImageKind } from '@shared/types'

const API = 'https://www.steamgriddb.com/api/v2'

/** Static images only (no animated ones); covers in the tall 2:3 shapes Steam uses. */
const QUERIES: Record<ImageKind, string> = {
  cover: 'grids/{ref}?dimensions=600x900,660x930,342x482&types=static',
  hero: 'heroes/{ref}?types=static',
  logo: 'logos/{ref}?types=static&mimes=image/png',
  icon: 'icons/{ref}?types=static&mimes=image/png'
}

async function call<T>(key: string, path: string): Promise<T | undefined> {
  try {
    const res = await net.fetch(`${API}/${path}`, { headers: { Authorization: `Bearer ${key}` } })
    if (!res.ok) return undefined
    const body = (await res.json()) as { success?: boolean; data?: T }
    return body.success ? body.data : undefined
  } catch {
    return undefined
  }
}

/** SteamGridDB's own id for a game Steam doesn't know, found by name. */
async function searchGameId(key: string, name: string): Promise<number | undefined> {
  const term = name.replace(/[™®©]/g, '').trim()
  if (!term) return undefined
  const results = await call<{ id: number }[]>(key, `search/autocomplete/${encodeURIComponent(term)}`)
  return results?.[0]?.id
}

/** Image URLs for one kind of artwork, most popular first. Empty when nothing is found. */
export async function steamGridDbUrls(key: string, kind: ImageKind, appId: number | undefined, name: string): Promise<string[]> {
  const lookup = async (ref: string): Promise<string[]> =>
    ((await call<{ url: string }[]>(key, QUERIES[kind].replace('{ref}', ref))) ?? []).slice(0, 3).map((i) => i.url)
  const bySteamId = appId ? await lookup(`steam/${appId}`) : []
  if (bySteamId.length) return bySteamId
  const id = await searchGameId(key, name)
  return id ? lookup(`game/${id}`) : []
}

/** Whether a key is accepted, for the Options dialog. */
export async function checkSteamGridDbKey(key: string): Promise<boolean> {
  try {
    const res = await net.fetch(`${API}/search/autocomplete/portal`, { headers: { Authorization: `Bearer ${key}` } })
    return res.ok
  } catch {
    return false
  }
}
