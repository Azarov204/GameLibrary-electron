// Details and box art for games that aren't on Steam (retro games, other stores), found by name.
// PCGamingWiki covers nearly every PC game and gives developer, publisher, release date, genres
// and the cover; Wikipedia gives a readable description and a second cover. Neither needs a key.
import { net } from 'electron'
import { fileUrl, findGamePage, namesAgree } from './pcgamingwiki'

export interface RetroMetadata {
  developer?: string
  publisher?: string
  releaseDate?: string
  description?: string
  genres?: string[]
  coverUrls: string[]
}

const stripRefs = (text: string): string =>
  text.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')

/** Values of every {{Infobox game/row/<row>|value|...}} template. */
function rowValues(text: string, row: string): string[] {
  const re = new RegExp(`\\{\\{Infobox game/row/${row}\\|([^|}]+)`, 'gi')
  const out: string[] = []
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const value = m[1].trim()
    if (value && !out.includes(value)) out.push(value)
  }
  return out
}

function toIsoDate(text: string): string | undefined {
  // Only full dates: a bare year would show up as "January 1".
  if (!/[a-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}/i.test(text)) return undefined
  const date = new Date(text.replace(',', ''))
  if (Number.isNaN(date.getTime())) return undefined
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function releaseDate(text: string): string | undefined {
  const re = /\{\{Infobox game\/row\/date\|([^|}]+)\|([^|}]+)/gi
  const dates: { platform: string; date?: string }[] = []
  for (let m = re.exec(text); m; m = re.exec(text)) dates.push({ platform: m[1].trim().toLowerCase(), date: toIsoDate(m[2].trim()) })
  return (dates.find((d) => d.platform === 'windows' && d.date) ?? dates.find((d) => d.date))?.date
}

/** Turn a line of wikitext into plain text. */
function plainText(wikitext: string): string {
  return wikitext
    .replace(/\{\{Glossary:([^|}]+)(?:\|[^}]*)?\}\}/gi, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fromPcGamingWiki(name: string): Promise<(RetroMetadata & { intro?: string }) | undefined> {
  const page = await findGamePage(name)
  if (!page) return undefined
  const text = stripRefs(page.text)
  const cover = /\|\s*cover\s*=\s*([^\n|]+)/i.exec(text)?.[1]?.trim()
  const coverUrl = cover ? await fileUrl(cover).catch(() => undefined) : undefined
  const genres = /\{\{Infobox game\/row\/taxonomy\/genres\s*\|([^}]*)\}\}/i
    .exec(text)?.[1]
    ?.split(',')
    .map((g) => g.trim())
    .filter(Boolean)
  const introLine = text.split('\n').find((line) => line.startsWith("'''"))
  const list = (values: string[]): string | undefined => (values.length ? values.join(', ') : undefined)
  return {
    developer: list(rowValues(text, 'developer')),
    publisher: list(rowValues(text, 'publisher')),
    releaseDate: releaseDate(text),
    genres: genres?.length ? genres : undefined,
    intro: introLine ? plainText(introLine) : undefined,
    coverUrls: coverUrl ? [coverUrl] : []
  }
}

async function fromWikipedia(name: string): Promise<{ description?: string; coverUrl?: string } | undefined> {
  const api = 'https://en.wikipedia.org/w/api.php'
  const params = new URLSearchParams({ action: 'query', list: 'search', srsearch: `${name} video game`, srlimit: '5', format: 'json' })
  const res = await net.fetch(`${api}?${params}`)
  if (!res.ok) return undefined
  const data = (await res.json()) as { query?: { search?: { title: string }[] } }
  // Article titles may carry a qualifier such as "(2004 video game)".
  const title = data.query?.search?.map((s) => s.title).find((t) => namesAgree(t.replace(/\s*\([^)]*\)\s*$/, ''), name))
  if (!title) return undefined
  const summary = await net.fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
  if (!summary.ok) return undefined
  const s = (await summary.json()) as { type?: string; extract?: string; originalimage?: { source?: string } }
  if (s.type === 'disambiguation') return undefined
  return { description: s.extract?.trim() || undefined, coverUrl: s.originalimage?.source }
}

/** Look a game up by name. Undefined when neither wiki has it. */
export async function lookupRetroMetadata(name: string): Promise<RetroMetadata | undefined> {
  const [pcgw, wiki] = await Promise.all([
    fromPcGamingWiki(name).catch(() => undefined),
    fromWikipedia(name).catch(() => undefined)
  ])
  if (!pcgw && !wiki) return undefined
  return {
    developer: pcgw?.developer,
    publisher: pcgw?.publisher,
    releaseDate: pcgw?.releaseDate,
    genres: pcgw?.genres,
    description: wiki?.description ?? pcgw?.intro,
    coverUrls: [...(pcgw?.coverUrls ?? []), ...(wiki?.coverUrl ? [wiki.coverUrl] : [])]
  }
}
