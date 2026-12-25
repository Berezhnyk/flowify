import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

type UpdateListener = (status: unknown) => void

// Minimal, safe bridge. The renderer stays a plain web app and can detect
// that it runs inside Electron via `window.flowify`.
contextBridge.exposeInMainWorld('flowify', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
  updates: {
    getStatus: () => ipcRenderer.invoke('updates:get-status'),
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    onStatus: (listener: UpdateListener) => {
      const handler = (_event: IpcRendererEvent, status: unknown) => listener(status)
      ipcRenderer.on('updates:status', handler)
      return () => {
        ipcRenderer.removeListener('updates:status', handler)
      }
    },
  },
})
