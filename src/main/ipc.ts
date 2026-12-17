// IPC handlers backing the `window.api` surface exposed by the preload script.
import { app, BrowserWindow, dialog, ipcMain, shell, type OpenDialogOptions } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppInfo, EditableGameFields, Game, ImageKind, NewGameInput, Settings, WindowAction } from '@shared/types'
import { IMAGE_KINDS, isPlatformId } from '@shared/types'
import type { LibraryStore } from './store'
import type { GameLauncher } from './launcher'
import type { MetadataService } from './metadata'
import type { UpdateService } from './updater'
import { inspectExecutable, scanFolder } from './scanner'
import { checkSteamGridDbKey } from './steamgriddb'

interface Deps {
  store: LibraryStore
  launcher: GameLauncher
  metadata: MetadataService
  updates: UpdateService
  getWindow: () => BrowserWindow | null
  broadcastLibrary: () => void
}

function assertString(value: unknown, what: string): string {
  if (typeof value !== 'string' || !value) throw new Error(`Invalid ${what}.`)
  return value
}

function assertImageKind(value: unknown): ImageKind {
  if (!(IMAGE_KINDS as readonly unknown[]).includes(value)) throw new Error('Invalid image kind.')
  return value as ImageKind
}

function parseNewGame(raw: unknown): NewGameInput | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.name !== 'string' || typeof r.executablePath !== 'string' || !isPlatformId(r.platform)) return null
  return { name: r.name, executablePath: r.executablePath, platform: r.platform }
}

export function registerIpc({ store, launcher, metadata, updates, getWindow, broadcastLibrary }: Deps): void {
  const openDialog = async (options: OpenDialogOptions): Promise<string | null> => {
    const win = getWindow()
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  }

  ipcMain.handle('library:list', () => store.list())

  ipcMain.handle('library:add', async (_e, inputs: unknown) => {
    if (!Array.isArray(inputs)) throw new Error('Invalid input.')
    const added: Game[] = []
    for (const raw of inputs) {
      const input = parseNewGame(raw)
      if (!input || store.hasExecutable(input.executablePath)) continue
      const id = randomUUID()
      added.push(store.insert({ ...input, id }))
    }
    broadcastLibrary()
    // Details and artwork are looked up in the background; the UI updates as they arrive.
    // With lookups turned off in Settings, games still get their executable's icon.
    const lookUp = store.getSettings().fetchOnAdd !== false
    for (const game of added) {
      if (lookUp) metadata.fetch(game.id, false).catch(() => undefined)
      else void metadata.useExeIconIfNone(game.id)
    }
    return added
  })

  ipcMain.handle('metadata:refresh', async (_e, id: unknown) => {
    const gameId = assertString(id, 'game id')
    const found = await metadata.fetch(gameId, true)
    if (!found) {
      throw new Error(
        "Couldn't find this game on Steam, PCGamingWiki or Wikipedia.\n\nCheck that its name is spelled the way the game's title is (for example \"Need for Speed: Underground 2\"), then try again."
      )
    }
    return store.get(gameId)
  })

  ipcMain.handle('metadata:pending', () => metadata.pendingIds())

  ipcMain.handle('library:update', (_e, id: unknown, patch: unknown) => {
    const game = store.update(assertString(id, 'game id'), (patch ?? {}) as Partial<EditableGameFields>)
    broadcastLibrary()
    return game
  })

  ipcMain.handle('library:remove', (_e, id: unknown) => {
    store.remove(assertString(id, 'game id'))
    broadcastLibrary()
  })

  ipcMain.handle('library:remove-many', (_e, ids: unknown) => {
    if (!Array.isArray(ids) || ids.length === 0) throw new Error('No games were selected.')
    store.removeMany(ids.map((id) => assertString(id, 'game id')))
    broadcastLibrary()
  })

  const idList = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && !!v) : []

  ipcMain.handle('collections:list', () => store.listCollections())
  ipcMain.handle('collections:create', (_e, name: unknown, gameIds: unknown) => {
    const c = store.createCollection(name, idList(gameIds))
    broadcastLibrary()
    return c
  })
  ipcMain.handle('collections:rename', (_e, id: unknown, name: unknown) => {
    const c = store.renameCollection(assertString(id, 'collection id'), name)
    broadcastLibrary()
    return c
  })
  ipcMain.handle('collections:delete', (_e, id: unknown) => {
    store.deleteCollection(assertString(id, 'collection id'))
    broadcastLibrary()
  })
  ipcMain.handle('collections:set-for-game', (_e, gameId: unknown, ids: unknown) => {
    store.setGameCollections(assertString(gameId, 'game id'), idList(ids))
    broadcastLibrary()
  })

  ipcMain.handle('metadata:fill-missing', () => {
    void metadata.fillMissingArtwork()
  })

  const appInfo = (): AppInfo => {
    const backups = store.backupStatus()
    return {
      version: app.getVersion(),
      electron: process.versions.electron,
      dataFolder: app.getPath('userData'),
      backupCount: backups.count,
      lastBackup: backups.last
    }
  }
  ipcMain.handle('app:info', () => appInfo())
  ipcMain.handle('data:backup-now', () => {
    store.backupNow()
    return appInfo()
  })
  ipcMain.handle('data:open-folder', async (_e, which: unknown) => {
    const folder = which === 'backups' ? store.backupsDir : app.getPath('userData')
    const error = await shell.openPath(folder)
    if (error) throw new Error(error)
  })

  ipcMain.handle('library:set-image', async (_e, id: unknown, kind: unknown) => {
    const gameId = assertString(id, 'game id')
    const imageKind = assertImageKind(kind)
    const path = await openDialog({
      title: `Choose a ${imageKind} image`,
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'ico'] }]
    })
    if (!path) return null
    const game = store.setImage(gameId, imageKind, path)
    broadcastLibrary()
    return game
  })

  ipcMain.handle('library:clear-image', (_e, id: unknown, kind: unknown) => {
    const game = store.clearImage(assertString(id, 'game id'), assertImageKind(kind))
    broadcastLibrary()
    return game
  })

  /** The games folder from Settings, if it still exists: where Add games starts browsing. */
  const gamesFolder = (): string | undefined => {
    const folder = store.getSettings().gamesFolder
    return folder && existsSync(folder) ? folder : undefined
  }

  const startingPoint = (path: unknown): string | undefined => {
    if (typeof path !== 'string' || !path) return undefined
    if (existsSync(path)) return path
    const dir = dirname(path)
    return existsSync(dir) ? dir : undefined
  }

  ipcMain.handle('dialog:pick-executable', (_e, current: unknown) =>
    openDialog({
      title: 'Choose a game executable',
      // Changing a game's executable starts at the current one (its folder if the file is gone).
      defaultPath: startingPoint(current) ?? gamesFolder(),
      properties: ['openFile'],
      filters:
        process.platform === 'win32'
          ? [{ name: 'Programs', extensions: ['exe'] }]
          : [{ name: 'All files', extensions: ['*'] }]
    })
  )

  ipcMain.handle('dialog:pick-folder', (_e, title: unknown, forGames: unknown) =>
    openDialog({
      title: typeof title === 'string' ? title : 'Choose a folder',
      defaultPath: forGames === true ? gamesFolder() : undefined,
      properties: ['openDirectory']
    })
  )

  const inLibrary = (p: string): boolean => store.hasExecutable(p)

  ipcMain.handle('scan:file', (_e, path: unknown) => inspectExecutable(assertString(path, 'path'), inLibrary))
  ipcMain.handle('scan:folder', (_e, path: unknown) => scanFolder(assertString(path, 'path'), inLibrary))

  ipcMain.handle('game:launch', async (_e, id: unknown) => {
    await launcher.launch(assertString(id, 'game id'))
    if (store.getSettings().minimizeOnLaunch) getWindow()?.minimize()
  })
  ipcMain.handle('game:stop', (_e, id: unknown) => launcher.stop(assertString(id, 'game id')))
  ipcMain.handle('game:running', () => launcher.runningIds())
  ipcMain.handle('game:show-in-folder', (_e, id: unknown) => {
    const game = store.get(assertString(id, 'game id'))
    if (!game?.executablePath) throw new Error('No executable is set for this game.')
    shell.showItemInFolder(game.executablePath)
  })
  ipcMain.handle('library:fetch-image', async (_e, id: unknown, kind: unknown) => {
    const gameId = assertString(id, 'game id')
    const imageKind = assertImageKind(kind)
    if (!(await metadata.fetchImage(gameId, imageKind))) throw new Error(`No ${imageKind} image was found for this game.`)
    return store.get(gameId)
  })

  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:set', async (_e, raw: unknown) => {
    const patch = (raw ?? {}) as Partial<Settings>
    const oldKey = store.getSettings().steamGridDbKey
    if (typeof patch.steamGridDbKey === 'string' && patch.steamGridDbKey.trim() && patch.steamGridDbKey.trim() !== oldKey) {
      if (!(await checkSteamGridDbKey(patch.steamGridDbKey.trim())))
        throw new Error('SteamGridDB did not accept this API key. Check that it was copied in full.')
    }
    const settings = store.setSettings(patch)
    // A new key can find artwork Steam didn't have: look again for games that are missing some.
    if (settings.steamGridDbKey && settings.steamGridDbKey !== oldKey) void metadata.fillMissingArtwork()
    return settings
  })

  // A fixed address, never one supplied by the renderer.
  ipcMain.on('open:steamgriddb-key-page', () => void shell.openExternal('https://www.steamgriddb.com/profile/preferences/api'))

  ipcMain.handle('update:state', () => updates.getState())
  ipcMain.handle('update:check', () => updates.check())
  ipcMain.on('update:install', () => updates.install())
  ipcMain.on('update:open-release', () => updates.openReleasePage())

  ipcMain.on('window:control', (e, action: WindowAction) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    if (action === 'minimize') win.minimize()
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize()
      else win.maximize()
    } else if (action === 'close') win.close()
  })
}
