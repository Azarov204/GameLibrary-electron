// Finds new versions on GitHub Releases.
//
// The Windows installer and the Linux AppImage update themselves through electron-updater:
// it reads latest.yml / latest-linux.yml from the newest release, downloads the new
// installer in the background, and installs it on restart (or when the app quits).
// The portable .exe and the tar.gz can't replace themselves, so for those we only ask
// GitHub's API whether a newer release exists and link to its page.
import { app, net, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '@shared/types'
import type { LibraryStore } from './store'

const REPO = 'Azarov204/GameLibrary-electron'
const RELEASES_URL = `https://github.com/${REPO}/releases`
const FIRST_CHECK_DELAY_MS = 10_000
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

/** Installer and AppImage builds can replace themselves; the portable .exe and the tar.gz can't. */
function selfUpdating(): boolean {
  if (!app.isPackaged) return false
  if (process.platform === 'win32') return !process.env.PORTABLE_EXECUTABLE_DIR
  if (process.platform === 'linux') return !!process.env.APPIMAGE
  return false
}

interface Version {
  core: number[]
  pre: string[]
}

function parseVersion(raw: string): Version | null {
  const v = raw.trim().replace(/^v/, '').split('+')[0]
  const dash = v.indexOf('-')
  const core = (dash < 0 ? v : v.slice(0, dash)).split('.').map(Number)
  if (core.length !== 3 || core.some((n) => !Number.isInteger(n) || n < 0)) return null
  return { core, pre: dash < 0 ? [] : v.slice(dash + 1).split('.') }
}

/** Semantic-version order: negative if a is older than b. A pre-release is older than its release. */
export function compareVersions(a: string, b: string): number {
  const va = parseVersion(a)
  const vb = parseVersion(b)
  if (!va || !vb) return 0
  for (let i = 0; i < 3; i++) if (va.core[i] !== vb.core[i]) return va.core[i] - vb.core[i]
  if (!va.pre.length || !vb.pre.length) return vb.pre.length - va.pre.length
  for (let i = 0; i < Math.max(va.pre.length, vb.pre.length); i++) {
    const x = va.pre[i]
    const y = vb.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny) return Number(x) - Number(y)
    if (nx !== ny) return nx ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

const isPrerelease = (v: string): boolean => (parseVersion(v)?.pre.length ?? 0) > 0

/** A short message instead of electron-updater's long ones (which can include whole HTTP responses). */
function friendlyError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err)
  if (/net::|ENOTFOUND|EAI_AGAIN|ECONNRE|ETIMEDOUT|getaddrinfo/i.test(text)) return "Couldn't reach GitHub. Check your internet connection."
  if (/rate limit|403/i.test(text)) return 'GitHub is limiting requests right now. Try again later.'
  return text.split('\n')[0].slice(0, 200)
}

/** No release published yet, or none with update files: nothing newer to offer. */
const noReleases = (err: unknown): boolean =>
  /404|Unable to find latest version|No published versions|Cannot find latest.*\.yml/i.test(err instanceof Error ? err.message : String(err))

export class UpdateService {
  private state: UpdateState
  private checking: Promise<void> | null = null

  constructor(
    private store: LibraryStore,
    private onChange: (state: UpdateState) => void
  ) {
    const currentVersion = app.getVersion()
    this.state = {
      status: app.isPackaged ? 'idle' : 'disabled',
      currentVersion,
      canSelfUpdate: selfUpdating(),
      releaseUrl: RELEASES_URL
    }
    if (this.state.canSelfUpdate) this.wireAutoUpdater()
  }

  /** Check shortly after startup, then every few hours, while automatic checks are on. */
  start(): void {
    if (this.state.status === 'disabled') return
    const auto = (): void => {
      if (this.store.getSettings().autoUpdate !== false) void this.check()
    }
    setTimeout(auto, FIRST_CHECK_DELAY_MS)
    setInterval(auto, CHECK_INTERVAL_MS)
  }

  getState(): UpdateState {
    return { ...this.state }
  }

  async check(): Promise<UpdateState> {
    const s = this.state.status
    // Nothing to check in development, and no need once a newer version is downloading or downloaded.
    if (s === 'disabled' || s === 'downloading' || s === 'ready') return this.getState()
    if (!this.checking) {
      this.checking = (this.state.canSelfUpdate ? this.checkSelfUpdating() : this.checkManually()).finally(() => {
        this.checking = null
      })
    }
    await this.checking
    return this.getState()
  }

  /** Restart and install the downloaded update. */
  install(): void {
    if (this.state.status !== 'ready') return
    // Silent install, then start the new version.
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
  }

  openReleasePage(): void {
    void shell.openExternal(this.state.releaseUrl)
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    if (patch.version) this.state.releaseUrl = `${RELEASES_URL}/tag/v${patch.version}`
    this.onChange(this.getState())
  }

  private wireAutoUpdater(): void {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    // Pre-releases are only offered to people already running one.
    autoUpdater.allowPrerelease = isPrerelease(app.getVersion())
    autoUpdater.on('update-available', (info) => this.set({ status: 'downloading', version: info.version, percent: 0, error: undefined }))
    autoUpdater.on('download-progress', (p) => this.set({ status: 'downloading', percent: Math.round(p.percent) }))
    autoUpdater.on('update-downloaded', (info) => this.set({ status: 'ready', version: info.version, percent: 100 }))
    autoUpdater.on('error', (err) => {
      // A failed download after a successful check: offer the release page instead.
      if (this.state.status === 'downloading') this.set({ status: 'available', error: friendlyError(err) })
    })
  }

  private async checkSelfUpdating(): Promise<void> {
    this.set({ status: 'checking', error: undefined })
    try {
      const result = await autoUpdater.checkForUpdates()
      const newer = result && compareVersions(result.updateInfo.version, app.getVersion()) > 0
      // When there is an update, the events above have already moved the state on.
      if (!newer) this.set({ status: 'up-to-date', checkedAt: new Date().toISOString() })
      else this.set({ checkedAt: new Date().toISOString() })
    } catch (err) {
      if (noReleases(err)) this.set({ status: 'up-to-date', checkedAt: new Date().toISOString() })
      else this.set({ status: 'error', error: friendlyError(err) })
    }
  }

  /** Portable and tar.gz builds: ask GitHub for the newest release and compare. */
  private async checkManually(): Promise<void> {
    this.set({ status: 'checking', error: undefined })
    try {
      const current = app.getVersion()
      const wantPre = isPrerelease(current)
      const url = wantPre
        ? `https://api.github.com/repos/${REPO}/releases?per_page=20`
        : `https://api.github.com/repos/${REPO}/releases/latest`
      const res = await net.fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Game-Library-Updater' } })
      if (res.status === 404) {
        this.set({ status: 'up-to-date', checkedAt: new Date().toISOString() })
        return
      }
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
      const body = (await res.json()) as { tag_name?: string; draft?: boolean } | { tag_name?: string; draft?: boolean }[]
      const tags = (Array.isArray(body) ? body : [body]).filter((r) => !r.draft && r.tag_name).map((r) => r.tag_name!.replace(/^v/, ''))
      const newest = tags.sort(compareVersions).pop()
      const checkedAt = new Date().toISOString()
      if (newest && compareVersions(newest, current) > 0) this.set({ status: 'available', version: newest, checkedAt })
      else this.set({ status: 'up-to-date', checkedAt })
    } catch (err) {
      this.set({ status: 'error', error: friendlyError(err) })
    }
  }
}
