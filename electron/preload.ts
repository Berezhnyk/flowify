import { contextBridge } from 'electron'

// Minimal, safe bridge. The renderer stays a plain web app and can detect
// that it runs inside Electron via `window.flowify`.
contextBridge.exposeInMainWorld('flowify', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
})
