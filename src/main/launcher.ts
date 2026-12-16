// Starts games, tracks which are running and records play time when they exit.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import type { LibraryStore } from './store'

interface LauncherEvents {
  runningChanged(ids: string[]): void
  libraryChanged(): void
  launchError(gameId: string, message: string): void
}

function describeSpawnError(err: unknown): string {
  const code = (err as NodeJS.ErrnoException)?.code
  switch (code) {
    case 'ENOENT':
      return 'the file could not be found.'
    case 'EACCES':
    case 'EPERM':
      return 'permission denied. On Linux, make sure the file is marked as executable.'
    case 'UNKNOWN':
    case 'ENOEXEC':
    case 'EFTYPE':
      return 'this file is not a program this system can run.'
    default:
      return err instanceof Error ? err.message : String(err)
  }
}

interface RunningGame {
  child: ChildProcess
  startedAt: number
}

export class GameLauncher {
  private running = new Map<string, RunningGame>()

  constructor(
    private store: LibraryStore,
    private events: LauncherEvents
  ) {}

  runningIds(): string[] {
    return [...this.running.keys()]
  }

  launch(id: string): void {
    if (this.running.has(id)) return
    const game = this.store.get(id)
    if (!game) throw new Error('Game not found.')
    const exe = game.executablePath
    if (!exe) throw new Error('No executable is set for this game. Choose one in Settings > Locations.')
    if (!existsSync(exe)) throw new Error(`The game's executable could not be found:\n${exe}`)
    if (process.platform !== 'win32' && /\.exe$/i.test(exe)) {
      throw new Error('Windows .exe files cannot be started directly on Linux yet (Wine/Proton support is planned).')
    }

    const useShell = process.platform !== 'win32' && /\.sh$/i.test(exe)
    let child: ChildProcess
    try {
      child = spawn(useShell ? 'sh' : exe, useShell ? [exe] : [], {
        cwd: dirname(exe),
        detached: true,
        stdio: 'ignore'
      })
    } catch (err) {
      throw new Error(`Could not start ${game.name}: ${describeSpawnError(err)}`)
    }

    child.once('spawn', () => {
      this.running.set(id, { child, startedAt: Date.now() })
      this.store.recordLaunch(id)
      this.events.libraryChanged()
      this.events.runningChanged(this.runningIds())
    })
    child.once('error', (err) => {
      const wasRunning = this.running.delete(id)
      if (wasRunning) this.events.runningChanged(this.runningIds())
      this.events.launchError(id, `Could not start ${game.name}: ${describeSpawnError(err)}`)
    })
    child.once('exit', () => {
      const entry = this.running.get(id)
      if (!entry) return
      this.running.delete(id)
      this.store.addPlayTime(id, (Date.now() - entry.startedAt) / 1000)
      this.events.libraryChanged()
      this.events.runningChanged(this.runningIds())
    })
  }

  stop(id: string): void {
    const entry = this.running.get(id)
    const pid = entry?.child.pid
    if (!entry || pid === undefined) return
    if (process.platform === 'win32') {
      // Kill the whole process tree: many games spawn a child process.
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true })
    } else {
      try {
        process.kill(-pid, 'SIGTERM') // detached => the game leads its own process group
      } catch {
        entry.child.kill('SIGTERM')
      }
    }
  }
}
