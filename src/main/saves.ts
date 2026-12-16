// Finds where a game keeps its save files, using PCGamingWiki's public wiki API (no key).
// Each game page lists save locations as templates such as
//   {{Game data/saves|Windows|{{p|userprofile}}\AppData\LocalLow\Team Cherry\Hollow Knight\*.dat}}
// The placeholders are expanded for this machine and the first folder that exists is used.
import { app, net } from 'electron'
import { promises as fs } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { dirname, join, sep } from 'node:path'
import type { Game } from '@shared/types'

const API = 'https://www.pcgamingwiki.com/w/api.php'

async function getJson<T>(params: Record<string, string>): Promise<T> {
  const url = `${API}?${new URLSearchParams({ ...params, format: 'json' })}`
  const res = await net.fetch(url)
  if (!res.ok) throw new Error(`PCGamingWiki returned HTTP ${res.status}`)
  return (await res.json()) as T
}

const normalize = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

async function pageText(title: string): Promise<string | undefined> {
  const data = await getJson<{ parse?: { wikitext?: { '*': string } } }>({
    action: 'parse',
    page: title,
    prop: 'wikitext',
    redirects: '1'
  })
  return data.parse?.wikitext?.['*']
}

/** Find the game's wiki page, preferring one whose Steam app id matches. */
async function findPage(game: Game): Promise<string | undefined> {
  const search = await getJson<[string, string[]]>({ action: 'opensearch', search: game.name, limit: '5' })
  const titles = search[1] ?? []
  const wanted = normalize(game.name)
  for (const title of titles) {
    const text = await pageText(title)
    if (!text) continue
    const ids = /\|\s*steam appid\s*=\s*([\d,\s]+)/i.exec(text)?.[1]?.split(/[,\s]+/).map(Number) ?? []
    if (game.steamAppId ? ids.includes(game.steamAppId) : normalize(title) === wanted) return text
  }
  return undefined
}

/** Pull the save paths for this OS out of the page's wikitext. */
function savePaths(text: string): string[] {
  const os = process.platform === 'win32' ? 'Windows' : 'Linux'
  const clean = text.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
  const paths: string[] = []
  const re = /\{\{Game data\/saves\|([^|}]+)\|((?:[^{}]|\{\{p\|[^}]*\}\})*)\}\}/gi
  for (let m = re.exec(clean); m; m = re.exec(clean)) {
    if (m[1].trim().toLowerCase() !== os.toLowerCase()) continue
    // Paths are separated by '|', but {{p|...}} placeholders contain '|' too: protect those first.
    for (const part of m[2].replace(/\{\{p\|/gi, '{{p:').split('|')) {
      const p = part.trim().replace(/\{\{p:/g, '{{p|')
      if (p && !/\{\{p\|hk/i.test(p)) paths.push(p) // registry entries aren't folders
    }
  }
  return paths
}

/** Expand {{p|...}} placeholders. Returns segments, where '*' means "any folder". */
function expand(path: string, game: Game): string | undefined {
  const home = homedir()
  const gameDir = game.executablePath ? dirname(game.executablePath) : undefined
  const steamDir = /^(.*?)[\\/]steamapps[\\/]/i.exec(game.executablePath)?.[1]
  const tokens: Record<string, string | undefined> = {
    userprofile: home,
    'userprofile\\documents': app.getPath('documents'),
    'userprofile\\appdata\\locallow': join(home, 'AppData', 'LocalLow'),
    appdata: process.env.APPDATA,
    localappdata: process.env.LOCALAPPDATA,
    programdata: process.env.PROGRAMDATA,
    public: process.env.PUBLIC,
    windir: process.env.WINDIR,
    username: userInfo().username,
    game: gameDir,
    steam: steamDir ?? (process.platform === 'win32' ? 'C:\\Program Files (x86)\\Steam' : join(home, '.local', 'share', 'Steam')),
    uid: '*',
    linuxhome: home,
    xdgconfighome: process.env.XDG_CONFIG_HOME ?? join(home, '.config'),
    xdgdatahome: process.env.XDG_DATA_HOME ?? join(home, '.local', 'share')
  }
  let unknown = false
  const out = path.replace(/\{\{p\|([^}]+)\}\}/gi, (_, name: string) => {
    const value = tokens[name.trim().toLowerCase()]
    if (value === undefined) unknown = true
    return value ?? ''
  })
  return unknown ? undefined : out
}

/** Resolve a path that may contain '*' segments (and a trailing file pattern) to an existing folder. */
async function resolveExisting(path: string): Promise<string | undefined> {
  const parts = path.split(/[\\/]+/).filter((p, i) => p || i === 0)
  // Drop a trailing file name or pattern such as *.sav or settings.ini. A bare '*' is a folder wildcard ({{p|uid}}).
  const last = parts[parts.length - 1] ?? ''
  const isFilePattern = last !== '*' && (last.includes('*') || /\.[a-z0-9]{1,5}$/i.test(last))
  if (isFilePattern) parts.pop()

  let candidates = [parts[0] === '' ? sep : parts[0] + sep]
  for (const part of parts.slice(1)) {
    const next: string[] = []
    for (const base of candidates) {
      if (part === '*' || part.includes('*')) {
        const re = new RegExp(`^${part.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i')
        const entries = await fs.readdir(base, { withFileTypes: true }).catch(() => [])
        for (const e of entries) if (e.isDirectory() && re.test(e.name)) next.push(join(base, e.name))
      } else {
        next.push(join(base, part))
      }
    }
    candidates = next.slice(0, 50)
    if (!candidates.length) return undefined
  }
  for (const c of candidates) {
    const st = await fs.stat(c).catch(() => null)
    if (st?.isDirectory()) return c
  }
  return undefined
}

/** Returns the first save folder that exists on this machine, or undefined. */
export async function findSaveFolder(game: Game): Promise<string | undefined> {
  const text = await findPage(game)
  if (!text) return undefined
  for (const raw of savePaths(text)) {
    const expanded = expand(raw, game)
    if (!expanded) continue
    const found = await resolveExisting(expanded)
    if (found) return found
  }
  return undefined
}
