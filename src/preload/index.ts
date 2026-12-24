import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { AppSettings, RendererApi } from '../shared/types'

const api: RendererApi = {
  app: {
    getVersion: () => ipcRenderer.invoke('app:version'),
    setDirtyCount: (count) => ipcRenderer.invoke('app:set-dirty-count', count)
  },
  files: {
    open: (pickMultiple) => ipcRenderer.invoke('files:open', pickMultiple),
    openDropped: (files) =>
      ipcRenderer.invoke(
        'files:open-dropped',
        files.map((file) => webUtils.getPathForFile(file))
      ),
    openRecent: (path) => ipcRenderer.invoke('files:open-recent', path),
    save: (path, content) => ipcRenderer.invoke('files:save', path, content),
    saveAs: (name, content) => ipcRenderer.invoke('files:save-as', name, content),
    confirmClose: (count) => ipcRenderer.invoke('files:confirm-close', count),
    getRecent: () => ipcRenderer.invoke('files:recent:get'),
    addRecent: (path) => ipcRenderer.invoke('files:recent:add', path)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:set', settings),
    chooseExportDirectory: () => ipcRenderer.invoke('settings:choose-export-directory')
  },
  session: {
    get: () => ipcRenderer.invoke('session:get'),
    set: (paths) => ipcRenderer.invoke('session:set', paths)
  },
  exports: {
    chooseDestination: (format, suggestedName) =>
      ipcRenderer.invoke('exports:choose-destination', format, suggestedName),
    run: (request) => ipcRenderer.invoke('exports:run', request),
    open: (path) => ipcRenderer.invoke('exports:open', path)
  }
}

contextBridge.exposeInMainWorld('markdownStudio', api)
