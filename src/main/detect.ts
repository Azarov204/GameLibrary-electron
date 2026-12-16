// Heuristics for guessing a game's launcher and a friendly name from its executable path.
import { basename, dirname } from 'node:path'
import type { PlatformId } from '@shared/types'

const PATH_RULES: [RegExp, PlatformId][] = [
  [/[\\/]steamapps[\\/]/i, 'steam'],
  [/[\\/]epic games[\\/]/i, 'epic'],
  [/[\\/](gog galaxy|gog games|gog\.com)[\\/]/i, 'gog'],
  [/[\\/](ea games|ea app|origin games)[\\/]/i, 'ea'],
  [/[\\/]ubisoft( game launcher)?[\\/]/i, 'ubisoft'],
  [/[\\/](battle\.net|blizzard( entertainment)?)[\\/]/i, 'battlenet'],
  [/[\\/](xboxgames|windowsapps)[\\/]/i, 'xbox'],
  [/[\\/]rockstar games[\\/]/i, 'rockstar'],
  [/[\\/]amazon games[\\/]/i, 'amazon'],
  [/[\\/]riot games[\\/]/i, 'riot']
]

const FILE_RULES: [RegExp, PlatformId][] = [
  [/^(steam_api(64)?\.dll|steam_appid\.txt|libsteam_api\.so)$/i, 'steam'],
  [/^(goggame-\d+\.(info|ico|dll|hashdb)|galaxy(64)?\.dll)$/i, 'gog'],
  [/^\.egstore$/i, 'epic'],
  [/^(uplay_r[12](_loader)?(64)?\.dll|upc_r2_loader64\.dll)$/i, 'ubisoft'],
  [/^(__installer|installerdata)$/i, 'ea'],
  [/^fuel\.json$/i, 'amazon'],
  [/^(socialclub.*\.dll|playgtav\.exe|launcher\.rpf)$/i, 'rockstar']
]

/** Guess which launcher installed a game from its path and the files around it. */
export function detectPlatform(exePath: string, nearbyFileNames: string[] = []): PlatformId {
  for (const [re, id] of PATH_RULES) if (re.test(exePath)) return id
  for (const [re, id] of FILE_RULES) if (nearbyFileNames.some((n) => re.test(n))) return id
  return 'other'
}

/** Folders that sit inside a game and say nothing about its name. */
const GENERIC_DIRS = new Set([
  'game', 'bin', 'bin64', 'bin32', 'binaries', 'win64', 'win32', 'wingdk', 'x64', 'x86', 'release',
  'retail', 'shipping', 'app', 'client', 'linux', 'windows', 'build', 'dist', 'exe', 'executable'
])

/** Folders that hold many games: stop walking up when we reach one. */
const LIBRARY_DIRS = new Set([
  'common', 'games', 'steamapps', 'steamlibrary', 'program files', 'program files (x86)', 'desktop',
  'downloads', 'documents', 'home', 'epic games', 'gog games', 'gog galaxy', 'xboxgames', 'ea games',
  'origin games', 'apps', 'opt', 'usr', 'rockstar games', 'amazon games', 'riot games'
])

export function cleanGameName(raw: string): string {
  let s = raw.replace(/\.(exe|x86_64|x86|sh|appimage|bin)$/i, '')
  s = s.replace(/-?(win64|win32|wingdk)-shipping$/i, '')
  s = s.replace(/[-_ ](x64|x86|x86_64|64bit|32bit|dx11|dx12|vulkan|win64|linux)$/i, '')
  s = s.replace(/[_.]+/g, ' ')
  s = s.replace(/([a-z])([A-Z])/g, '$1 $2')
  s = s.replace(/\s+/g, ' ').trim()
  return s || raw
}

export function isLibraryDirName(name: string): boolean {
  return LIBRARY_DIRS.has(name.toLowerCase())
}

export function isGenericDirName(name: string): boolean {
  return GENERIC_DIRS.has(name.toLowerCase())
}

/** Suggest a name: the nearest meaningful folder name, falling back to the file name. */
export function suggestName(exePath: string): string {
  let dir = dirname(exePath)
  for (let i = 0; i < 4; i++) {
    const name = basename(dir)
    if (!name || isLibraryDirName(name)) break
    if (!isGenericDirName(name)) return cleanGameName(name)
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return cleanGameName(basename(exePath))
}
