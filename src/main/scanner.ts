// Walks a folder, finds executables and scores how likely each one is a game.
//
// This is a rule-based scorer rather than an ML model: the signals that separate a game
// from its helper programs (engine files next to it, name matching the folder, size,
// "uninstall"/"crashhandler"-style names) are cheap to check and very reliable, and it
// keeps the app small with no model download. The reasons behind each score are returned
// so the UI can explain its picks.
import { promises as fs, type Dirent } from 'node:fs'
import { basename, extname, join, relative, sep } from 'node:path'
import type { GameCandidate, ScanResult } from '@shared/types'
import { cleanGameName, detectPlatform, isGenericDirName, suggestName } from './detect'

const MAX_DEPTH = 7
const MAX_ENTRIES = 200_000
const TIME_LIMIT_MS = 30_000
const MAX_OTHER_CANDIDATES = 400
const RECOMMEND_THRESHOLD = 45
const SINGLE_GAME_THRESHOLD = 55

const SKIP_DIRS = new Set([
  'node_modules', '__pycache__', '_commonredist', 'commonredist', 'redist', '_redist', 'redistributables',
  '__installer', 'installer', 'installers', 'directx', 'dotnetfx', 'vcredist', 'prerequisites', 'prereqs',
  '$recycle.bin', 'system volume information', 'windows', 'engine', 'easyanticheat', 'battleye',
  'crashreportclient', 'shadercache', 'logs', 'saves', 'screenshots'
])

const BAD_NAME =
  /(unins\d*|uninstall|setup|install|vc_?redist|dxsetup|dxwebsetup|dotnet|directx|crash|reporter|bugsplat|sentry|updater|update|patcher|helper|service|easyanticheat|eac_|battleye|^be_|redist|prereq|cefprocess|webhelper|notification|overlay|benchmark|configurator|config|settings|dedicated|server|editor|sdk|python|^7z|quicksfv|oalinst|physx|touchup|cleanup|register|activation|dump|debug|elevate|subprocess|unitycrash|crs-|handler|unrealcef|repair|verify|modmanager|mod_manager)/i

const WIN_EXT = new Set(['.exe'])
const UNIX_EXT = new Set(['.exe', '.x86_64', '.x86', '.appimage', '.sh'])

interface ExeInfo {
  path: string
  name: string
  dir: string
  size: number
}

interface ScoreContext {
  groupDir: string
  groupName: string
  siblings: string[]
}

async function isElf(path: string): Promise<boolean> {
  let handle: fs.FileHandle | undefined
  try {
    handle = await fs.open(path, 'r')
    const buf = Buffer.alloc(4)
    await handle.read(buf, 0, 4, 0)
    return buf[0] === 0x7f && buf.toString('latin1', 1, 4) === 'ELF'
  } catch {
    return false
  } finally {
    await handle?.close()
  }
}

async function isExecutableFile(path: string, name: string): Promise<boolean> {
  const ext = extname(name).toLowerCase()
  if (process.platform === 'win32') return WIN_EXT.has(ext)
  if (UNIX_EXT.has(ext)) return true
  if (ext !== '') return false
  try {
    const st = await fs.stat(path)
    if ((st.mode & 0o111) === 0) return false
  } catch {
    return false
  }
  return isElf(path)
}

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const tokens = (s: string): string[] =>
  cleanGameName(s)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3)

function scoreExe(exe: ExeInfo, ctx: ScoreContext): { score: number; reasons: string[] } {
  const reasons: string[] = []
  let score = 35
  const base = exe.name.replace(/\.[^.]+$/, '')
  const baseLower = base.toLowerCase()
  const sib = new Set(ctx.siblings.map((n) => n.toLowerCase()))

  if (BAD_NAME.test(baseLower)) {
    score -= 55
    reasons.push('Name looks like a tool, installer or helper')
  } else if (/launch/.test(baseLower)) {
    score -= 10
    reasons.push('Looks like a launcher rather than the game')
  }

  const nb = norm(base)
  const ng = norm(ctx.groupName)
  if (nb.length >= 3 && ng.length >= 3 && (ng.includes(nb) || nb.includes(ng))) {
    score += 30
    reasons.push('Name matches the game folder')
  } else {
    const groupTokens = new Set(tokens(ctx.groupName))
    if (tokens(base).some((t) => groupTokens.has(t))) {
      score += 15
      reasons.push('Name partly matches the game folder')
    }
  }

  if (sib.has('unityplayer.dll') || sib.has(`${baseLower}_data`)) {
    score += 25
    reasons.push('Unity game files next to it')
  }
  if (/-(win64|win32|wingdk)-shipping$/i.test(base)) {
    score += 20
    reasons.push('Unreal Engine game binary')
  }
  if (sib.has(`${baseLower}.pck`)) {
    score += 25
    reasons.push('Godot game data next to it')
  }
  if (sib.has('data.win') || sib.has('game.unx')) {
    score += 20
    reasons.push('GameMaker game data next to it')
  }
  if ([...sib].some((n) => /^(steam_api(64)?\.dll|goggame-|eossdk-win64-shipping\.dll)|\.pak$/.test(n))) {
    score += 10
    reasons.push('Game runtime files nearby')
  }

  const depth = relative(ctx.groupDir, exe.dir).split(sep).filter(Boolean).length
  if (depth === 0) {
    score += 10
    reasons.push('At the top of the game folder')
  } else if (depth >= 4) {
    score -= 10
    reasons.push('Deeply nested')
  }

  if (exe.size < 200 * 1024) {
    score -= 15
    reasons.push('Very small file')
  } else if (exe.size > 20 * 1024 * 1024) {
    score += 10
    reasons.push('Large executable')
  } else if (exe.size > 2 * 1024 * 1024) {
    score += 5
  }

  return { score: Math.max(0, Math.min(100, score)), reasons }
}

export async function scanFolder(root: string, isInLibrary: (path: string) => boolean): Promise<ScanResult> {
  const deadline = Date.now() + TIME_LIMIT_MS
  const exes: ExeInfo[] = []
  const listings = new Map<string, string[]>()
  const queue: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }]
  let entries = 0
  let truncated = false

  for (let i = 0; i < queue.length; i++) {
    const { dir, depth } = queue[i]
    let list: Dirent[]
    try {
      list = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    entries += list.length
    if (entries > MAX_ENTRIES || Date.now() > deadline) {
      truncated = true
      break
    }
    let hasExe = false
    for (const ent of list) {
      const full = join(dir, ent.name)
      // Symlinks are neither: skipping them avoids loops.
      if (ent.isDirectory()) {
        const lower = ent.name.toLowerCase()
        if (depth < MAX_DEPTH && !SKIP_DIRS.has(lower) && !ent.name.startsWith('.')) {
          queue.push({ dir: full, depth: depth + 1 })
        }
      } else if (ent.isFile() && (await isExecutableFile(full, ent.name))) {
        const st = await fs.stat(full).catch(() => null)
        if (st) {
          exes.push({ path: full, name: ent.name, dir, size: st.size })
          hasExe = true
        }
      }
    }
    if (hasExe) listings.set(dir, list.map((d) => d.name))
  }

  // Is the chosen folder itself one game, or a library holding many game folders?
  const rootName = basename(root)
  const rootExes = exes.filter((e) => e.dir === root)
  const singleGame = rootExes.some(
    (e) => scoreExe(e, { groupDir: root, groupName: rootName, siblings: listings.get(root) ?? [] }).score >= SINGLE_GAME_THRESHOLD
  )

  const groups = new Map<string, ExeInfo[]>()
  for (const exe of exes) {
    const key = singleGame ? '' : (relative(root, exe.dir).split(sep)[0] ?? '')
    const list = groups.get(key) ?? []
    list.push(exe)
    groups.set(key, list)
  }

  const recommended: GameCandidate[] = []
  const others: GameCandidate[] = []

  for (const [key, list] of groups) {
    const groupDir = key ? join(root, key) : root
    const groupName = key || rootName
    const groupRootNames = listings.get(groupDir) ?? (await fs.readdir(groupDir).catch(() => [] as string[]))

    const scored = list
      .map((exe) => ({ exe, ...scoreExe(exe, { groupDir, groupName, siblings: listings.get(exe.dir) ?? [] }) }))
      .sort((a, b) => b.score - a.score)

    scored.forEach(({ exe, score, reasons }, index) => {
      let name: string
      if (key) name = isGenericDirName(key) ? suggestName(exe.path) : cleanGameName(key)
      else if (singleGame) name = isGenericDirName(rootName) ? suggestName(exe.path) : cleanGameName(rootName)
      else name = cleanGameName(exe.name)

      const candidate: GameCandidate = {
        executablePath: exe.path,
        suggestedName: name,
        platform: detectPlatform(exe.path, [...(listings.get(exe.dir) ?? []), ...groupRootNames]),
        confidence: score,
        recommended: index === 0 && score >= RECOMMEND_THRESHOLD,
        reasons,
        alreadyInLibrary: isInLibrary(exe.path)
      }
      if (candidate.recommended) recommended.push(candidate)
      else if (score >= 10) others.push(candidate)
    })
  }

  recommended.sort((a, b) => a.suggestedName.localeCompare(b.suggestedName))
  others.sort((a, b) => b.confidence - a.confidence)

  return {
    root,
    candidates: [...recommended, ...others.slice(0, MAX_OTHER_CANDIDATES)],
    filesScanned: entries,
    truncated
  }
}

/** Build a candidate for a single executable the user picked by hand. */
export async function inspectExecutable(path: string, isInLibrary: (path: string) => boolean): Promise<GameCandidate> {
  const st = await fs.stat(path)
  if (!st.isFile()) throw new Error('That is not a file.')
  const dir = join(path, '..')
  const siblings = await fs.readdir(dir).catch(() => [] as string[])
  const exe: ExeInfo = { path, name: basename(path), dir, size: st.size }
  const name = suggestName(path)
  const { score, reasons } = scoreExe(exe, { groupDir: dir, groupName: name, siblings })
  return {
    executablePath: path,
    suggestedName: name,
    platform: detectPlatform(path, siblings),
    confidence: score,
    recommended: true,
    reasons,
    alreadyInLibrary: isInLibrary(path)
  }
}
