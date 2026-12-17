import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Collection, Game, LaunchError, LibraryApi, UpdateState } from '../shared/types'

function subscribe<T>(channel: string) {
  return (cb: (payload: T) => void): (() => void) => {
    const listener = (_e: IpcRendererEvent, payload: T): void => cb(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

const api: LibraryApi = {
  platform: process.platform,
  listGames: () => ipcRenderer.invoke('library:list'),
  addGames: (inputs) => ipcRenderer.invoke('library:add', inputs),
  updateGame: (id, patch) => ipcRenderer.invoke('library:update', id, patch),
  removeGame: (id) => ipcRenderer.invoke('library:remove', id),
  removeGames: (ids) => ipcRenderer.invoke('library:remove-many', ids),
  fillMissingArtwork: () => ipcRenderer.invoke('metadata:fill-missing'),
  listCollections: () => ipcRenderer.invoke('collections:list'),
  createCollection: (name, gameIds) => ipcRenderer.invoke('collections:create', name, gameIds),
  renameCollection: (id, name) => ipcRenderer.invoke('collections:rename', id, name),
  deleteCollection: (id) => ipcRenderer.invoke('collections:delete', id),
  setGameCollections: (gameId, ids) => ipcRenderer.invoke('collections:set-for-game', gameId, ids),
  onCollectionsChanged: subscribe<Collection[]>('collections:changed'),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openDataFolder: (which) => ipcRenderer.invoke('data:open-folder', which),
  backupNow: () => ipcRenderer.invoke('data:backup-now'),
  setGameImage: (id, kind) => ipcRenderer.invoke('library:set-image', id, kind),
  clearGameImage: (id, kind) => ipcRenderer.invoke('library:clear-image', id, kind),
  fetchGameImage: (id, kind) => ipcRenderer.invoke('library:fetch-image', id, kind),
  pickExecutable: (current) => ipcRenderer.invoke('dialog:pick-executable', current),
  pickFolder: (title, forGames) => ipcRenderer.invoke('dialog:pick-folder', title, forGames),
  inspectExecutable: (path) => ipcRenderer.invoke('scan:file', path),
  scanFolder: (path) => ipcRenderer.invoke('scan:folder', path),
  launchGame: (id) => ipcRenderer.invoke('game:launch', id),
  stopGame: (id) => ipcRenderer.invoke('game:stop', id),
  getRunningGames: () => ipcRenderer.invoke('game:running'),
  showInFolder: (id) => ipcRenderer.invoke('game:show-in-folder', id),
  refreshMetadata: (id) => ipcRenderer.invoke('metadata:refresh', id),
  getMetadataPending: () => ipcRenderer.invoke('metadata:pending'),
  onMetadataPending: subscribe<string[]>('metadata:pending-changed'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  openSteamGridDbKeyPage: () => ipcRenderer.send('open:steamgriddb-key-page'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  getUpdateState: () => ipcRenderer.invoke('update:state'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  openReleasePage: () => ipcRenderer.send('update:open-release'),
  onUpdateState: subscribe<UpdateState>('update:state-changed'),
  windowControl: (action) => ipcRenderer.send('window:control', action),
  onLibraryChanged: subscribe<Game[]>('library:changed'),
  onRunningChanged: subscribe<string[]>('game:running-changed'),
  onLaunchError: subscribe<LaunchError>('game:launch-error')
}

contextBridge.exposeInMainWorld('api', api)
