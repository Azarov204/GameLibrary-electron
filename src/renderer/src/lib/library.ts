import type { Game, PlatformId } from '@shared/types'
import { platformLabel } from '@shared/types'

export type SortKey = 'name' | 'releaseDate' | 'lastPlayed' | 'playTime' | 'addedAt' | 'platform'
export type SortDir = 'asc' | 'desc'

export const SORT_OPTIONS: { key: SortKey; label: string; defaultDir: SortDir }[] = [
  { key: 'name', label: 'Alphabetical', defaultDir: 'asc' },
  { key: 'releaseDate', label: 'Release date', defaultDir: 'desc' },
  { key: 'lastPlayed', label: 'Last played', defaultDir: 'desc' },
  { key: 'playTime', label: 'Play time', defaultDir: 'desc' },
  { key: 'addedAt', label: 'Recently added', defaultDir: 'desc' },
  { key: 'platform', label: 'Launcher', defaultDir: 'asc' }
]

export interface Matcher {
  test: (text: string) => boolean
  error: string | null
}

/** Build a case-insensitive regex matcher; invalid patterns fall back to a plain-text match. */
export function buildMatcher(query: string): Matcher {
  const q = query.trim()
  if (!q) return { test: () => true, error: null }
  try {
    const re = new RegExp(q, 'i')
    return { test: (t) => re.test(t), error: null }
  } catch (err) {
    const lower = q.toLowerCase()
    return {
      test: (t) => t.toLowerCase().includes(lower),
      error: err instanceof Error ? err.message.replace(/^Invalid regular expression: (\/.*\/\w*: )?/, '') : 'Invalid pattern'
    }
  }
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function sortValue(game: Game, key: SortKey): string | number | undefined {
  switch (key) {
    case 'name':
      return game.name
    case 'releaseDate':
      return game.releaseDate
    case 'lastPlayed':
      return game.lastPlayed
    case 'playTime':
      return game.playTimeSeconds || undefined
    case 'addedAt':
      return game.addedAt
    case 'platform':
      return platformLabel(game.platform)
  }
}

export function filterAndSort(
  games: Game[],
  opts: { matcher: Matcher; hiddenPlatforms: Set<PlatformId>; sortKey: SortKey; sortDir: SortDir }
): Game[] {
  const dir = opts.sortDir === 'asc' ? 1 : -1
  return games
    .filter((g) => !opts.hiddenPlatforms.has(g.platform) && opts.matcher.test(g.name))
    .sort((a, b) => {
      const va = sortValue(a, opts.sortKey)
      const vb = sortValue(b, opts.sortKey)
      // Games missing the value always go last, whichever the direction.
      if (va === undefined && vb !== undefined) return 1
      if (vb === undefined && va !== undefined) return -1
      if (va !== undefined && vb !== undefined && va !== vb) {
        const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb))
        if (cmp !== 0) return cmp * dir
      }
      return collator.compare(a.name, b.name)
    })
}
