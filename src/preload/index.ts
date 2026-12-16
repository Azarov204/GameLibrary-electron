import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Game, LaunchError, LibraryApi } from '../shared/types'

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
  setGameImage: (id, kind) => ipcRenderer.invoke('library:set-image', id, kind),
  clearGameImage: (id, kind) => ipcRenderer.invoke('library:clear-image', id, kind),
  fetchGameImage: (id, kind) => ipcRenderer.invoke('library:fetch-image', id, kind),
  pickExecutable: () => ipcRenderer.invoke('dialog:pick-executable'),
  pickFolder: (title) => ipcRenderer.invoke('dialog:pick-folder', title),
  inspectExecutable: (path) => ipcRenderer.invoke('scan:file', path),
  scanFolder: (path) => ipcRenderer.invoke('scan:folder', path),
  launchGame: (id) => ipcRenderer.invoke('game:launch', id),
  stopGame: (id) => ipcRenderer.invoke('game:stop', id),
  getRunningGames: () => ipcRenderer.invoke('game:running'),
  showInFolder: (id) => ipcRenderer.invoke('game:show-in-folder', id),
  openSaveFolder: (id) => ipcRenderer.invoke('game:open-save-folder', id),
  findSaveFolder: (id) => ipcRenderer.invoke('game:find-save-folder', id),
  refreshMetadata: (id) => ipcRenderer.invoke('metadata:refresh', id),
  getMetadataPending: () => ipcRenderer.invoke('metadata:pending'),
  onMetadataPending: subscribe<string[]>('metadata:pending-changed'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  openSteamGridDbKeyPage: () => ipcRenderer.send('open:steamgriddb-key-page'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  windowControl: (action) => ipcRenderer.send('window:control', action),
  onLibraryChanged: subscribe<Game[]>('library:changed'),
  onRunningChanged: subscribe<string[]>('game:running-changed'),
  onLaunchError: subscribe<LaunchError>('game:launch-error')
}

contextBridge.exposeInMainWorld('api', api)
