import { app, BrowserWindow, dialog, nativeTheme, net, protocol } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { IMAGE_PROTOCOL } from '@shared/types'
import { LibraryStore } from './store'
import { GameLauncher } from './launcher'
import { registerIpc } from './ipc'
import { MetadataService } from './metadata'
import { UpdateService } from './updater'

protocol.registerSchemesAsPrivileged([
  { scheme: IMAGE_PROTOCOL, privileges: { standard: true, secure: true, supportFetchAPI: true } }
])

let mainWindow: BrowserWindow | null = null

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  app.whenReady().then(start)
}

function start(): void {
  let store: LibraryStore
  try {
    store = new LibraryStore(app.getPath('userData'), {
      theme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
    })
  } catch (err) {
    // Never continue with an empty library when the real one couldn't be read: the next save would erase it.
    dialog.showErrorBox(
      'Game Library could not start',
      `${err instanceof Error ? err.message : String(err)}\n\nYour library has not been changed. Close any program that might be using the file and try again.`
    )
    app.quit()
    return
  }

  const send = (channel: string, payload: unknown): void => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload)
  }
  // Collections hold game ids, so they are sent along with every library change.
  const broadcastLibrary = (): void => {
    send('library:changed', store.list())
    send('collections:changed', store.listCollections())
  }

  const launcher = new GameLauncher(store, {
    libraryChanged: broadcastLibrary,
    runningChanged: (ids) => send('game:running-changed', ids),
    launchError: (gameId, message) => send('game:launch-error', { gameId, message })
  })

  const metadata = new MetadataService(store, {
    libraryChanged: broadcastLibrary,
    pendingChanged: (ids) => send('metadata:pending-changed', ids)
  })

  // Serve stored cover/hero/icon images. Only plain file names inside the image folder are allowed.
  protocol.handle(IMAGE_PROTOCOL, (request) => {
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ''))
    if (!/^[\w.-]+$/.test(name) || name.includes('..')) return new Response('Bad request', { status: 400 })
    return net.fetch(pathToFileURL(join(store.imagesDir, name)).toString())
  })

  const updates = new UpdateService(store, (state) => send('update:state-changed', state))

  registerIpc({ store, launcher, metadata, updates, getWindow: () => mainWindow, broadcastLibrary })
  createWindow(store.getSettings().theme)
  updates.start()

  // When artwork sources improve, look again for games that are missing images (existing ones are kept).
  const ARTWORK_VERSION = 3 // 3: games not on Steam are looked up on PCGamingWiki and Wikipedia
  if ((store.getSettings().artworkVersion ?? 0) < ARTWORK_VERSION) {
    void metadata
      .fillMissingArtwork()
      .then(() => store.setArtworkVersion(ARTWORK_VERSION))
      .catch((err) => console.error('Artwork refill failed', err))
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(store.getSettings().theme)
  })
}

function createWindow(theme: 'light' | 'dark'): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    show: false,
    title: 'Game Library',
    backgroundColor: theme === 'dark' ? '#2a2740' : '#efe9df',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // This window only ever shows the app itself.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) mainWindow.loadURL(devUrl)
  else mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
