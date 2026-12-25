import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  shell,
  type MenuItemConstructorOptions,
  type MessageBoxOptions,
} from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import fs from 'node:fs'
import path from 'node:path'

const isMac = process.platform === 'darwin'
const isDev = !app.isPackaged
const devServerUrl = process.env.VITE_DEV_SERVER_URL

let mainWindow: BrowserWindow | null = null

type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  availableVersion?: string
  percent?: number
  error?: string
}

const UPDATE_CHECK_INTERVAL = 24 * 60 * 60 * 1000
const UPDATE_STARTUP_DELAY = 3000

let updateStatus: UpdateStatus = { state: 'idle', currentVersion: app.getVersion() }
let updaterInitialized = false
let prompting = false
let manualCheck = false
let declinedVersion: string | null = null
let updateTimer: NodeJS.Timeout | null = null

function logUpdater(level: string, message: unknown): void {
  const line = `[${new Date().toISOString()}] [${level}] ${
    message instanceof Error ? message.stack ?? message.message : String(message)
  }\n`
  if (level === 'error') {
    console.error('[updater]', message)
  } else if (level === 'warn') {
    console.warn('[updater]', message)
  } else {
    console.log('[updater]', message)
  }
  try {
    const dir = app.getPath('userData')
    fs.mkdirSync(dir, { recursive: true })
    fs.appendFileSync(path.join(dir, 'updater.log'), line)
  } catch {
    // Logging must never break the updater.
  }
}

// Desktop builds update from GitHub Releases (the publish config in electron-builder.yml).
// Development runs, and Linux builds not running as an AppImage, stay quiet.
function updatesSupported(): boolean {
  if (!app.isPackaged || isDev) {
    return false
  }
  if (process.platform === 'linux' && !process.env.APPIMAGE) {
    return false
  }
  return true
}

function showMessage(options: MessageBoxOptions): Promise<Electron.MessageBoxReturnValue> {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return dialog.showMessageBox(mainWindow, options)
  }
  return dialog.showMessageBox(options)
}

function setUpdateStatus(patch: Partial<UpdateStatus>): void {
  updateStatus = { ...updateStatus, ...patch }
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('updates:status', updateStatus)
    }
  }
}

function releaseNotesText(info: UpdateInfo): string {
  const notes = info.releaseNotes
  let text = ''
  if (typeof notes === 'string') {
    text = notes
  } else if (Array.isArray(notes)) {
    text = notes.map((entry) => entry.note ?? '').join('\n')
  }
  text = text.trim()
  return text.length > 700 ? `${text.slice(0, 700)}...` : text
}

async function checkForUpdates(manual: boolean): Promise<void> {
  if (!updatesSupported()) {
    if (manual) {
      await showMessage({
        type: 'info',
        title: 'Updates Unavailable',
        message: 'Automatic updates are not available for this build.',
        detail: app.isPackaged
          ? 'On Linux, automatic updates require the AppImage build.'
          : 'Run a packaged build to check for updates.',
        buttons: ['OK'],
      })
    }
    return
  }
  if (updateStatus.state === 'downloading' || updateStatus.state === 'downloaded') {
    return
  }
  if (manual) {
    manualCheck = true
    declinedVersion = null
  }
  try {
    await autoUpdater.checkForUpdates()
  } catch {
    // The error event reports the failure and shows a dialog for manual checks.
  }
}

async function downloadUpdate(): Promise<void> {
  if (!updatesSupported()) {
    return
  }
  try {
    await autoUpdater.downloadUpdate()
  } catch {
    // The error event reports the failure and shows a dialog for manual checks.
  }
}

async function handleUpdateAvailable(info: UpdateInfo): Promise<void> {
  if (prompting) {
    return
  }
  if (!manualCheck && declinedVersion === info.version) {
    return
  }
  prompting = true
  let accepted = false
  try {
    const notes = releaseNotesText(info)
    const detail = `You have Flowify ${app.getVersion()}.${notes ? `\n\n${notes}` : ''}\n\nDownload and install now?`
    const { response } = await showMessage({
      type: 'info',
      title: 'Update Available',
      message: `Flowify ${info.version} is available`,
      detail,
      buttons: ['Download Update', 'Later'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    })
    accepted = response === 0
    if (!accepted) {
      declinedVersion = info.version
      manualCheck = false
    }
  } finally {
    prompting = false
  }
  if (accepted) {
    setUpdateStatus({ state: 'downloading', percent: 0, error: undefined })
    void downloadUpdate()
  }
}

async function handleUpdateDownloaded(info: UpdateInfo): Promise<void> {
  if (prompting) {
    return
  }
  prompting = true
  let restart = false
  try {
    const { response } = await showMessage({
      type: 'info',
      title: 'Update Ready',
      message: `Flowify ${info.version} is ready to install`,
      detail:
        'Restart Flowify to install the update now. Flowify will relaunch automatically. If you choose Later, the update installs the next time you quit Flowify.',
      buttons: ['Restart Now', 'Later'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    })
    restart = response === 0
  } finally {
    prompting = false
  }
  if (restart) {
    // Silent (/S) + force relaunch: installs without opening the NSIS wizard.
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
  }
}

function initAutoUpdater(): void {
  if (updaterInitialized) {
    return
  }
  updaterInitialized = true

  ipcMain.handle('updates:get-status', () => updateStatus)
  ipcMain.handle('updates:check', async () => {
    await checkForUpdates(true)
    return updateStatus
  })
  ipcMain.handle('updates:download', () => {
    if (updateStatus.state === 'available') {
      setUpdateStatus({ state: 'downloading', percent: 0, error: undefined })
      void downloadUpdate()
    }
    return updateStatus
  })
  ipcMain.handle('updates:install', () => {
    if (updateStatus.state !== 'downloaded') {
      return false
    }
    // Silent (/S) + force relaunch: installs without opening the NSIS wizard.
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
    return true
  })

  if (!updatesSupported()) {
    return
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.disableWebInstaller = true
  autoUpdater.logger = {
    info: (message?: unknown) => logUpdater('info', message),
    warn: (message?: unknown) => logUpdater('warn', message),
    error: (message?: unknown) => logUpdater('error', message),
    debug: (message?: unknown) => logUpdater('debug', message),
  }

  autoUpdater.on('checking-for-update', () => {
    setUpdateStatus({ state: 'checking', availableVersion: undefined, percent: undefined, error: undefined })
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    setUpdateStatus({
      state: 'available',
      availableVersion: info.version,
      percent: undefined,
      error: undefined,
    })
    void handleUpdateAvailable(info)
  })

  autoUpdater.on('update-not-available', () => {
    setUpdateStatus({ state: 'not-available', availableVersion: undefined, percent: undefined, error: undefined })
    if (manualCheck) {
      manualCheck = false
      void showMessage({
        type: 'info',
        title: 'No Updates',
        message: 'Flowify is up to date',
        detail: `You are running Flowify ${app.getVersion()}.`,
        buttons: ['OK'],
      })
    }
  })

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    setUpdateStatus({ state: 'downloading', percent: Math.round(progress.percent) })
  })

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    manualCheck = false
    setUpdateStatus({
      state: 'downloaded',
      availableVersion: info.version,
      percent: 100,
      error: undefined,
    })
    void handleUpdateDownloaded(info)
  })

  autoUpdater.on('error', (error: Error) => {
    logUpdater('error', error)
    setUpdateStatus({ state: 'error', error: error?.message ?? String(error) })
    if (manualCheck) {
      manualCheck = false
      void showMessage({
        type: 'error',
        title: 'Update Error',
        message: 'Flowify could not update.',
        detail: error?.message ?? String(error),
        buttons: ['OK'],
      })
    }
  })

  setTimeout(() => void checkForUpdates(false), UPDATE_STARTUP_DELAY)
  updateTimer = setInterval(() => void checkForUpdates(false), UPDATE_CHECK_INTERVAL)
  if (updateTimer.unref) {
    updateTimer.unref()
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    show: false,
    backgroundColor: '#1e1e1e',
    title: 'Flowify',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  // Open external links in the system browser instead of inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  // Prevent navigating away from the app (e.g. dropped links).
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedOrigin = devServerUrl ? new URL(devServerUrl).origin : 'file://'
    const targetOrigin = url.startsWith('file://') ? 'file://' : new URL(url).origin
    if (targetOrigin !== allowedOrigin) {
      event.preventDefault()
      if (url.startsWith('http://') || url.startsWith('https://')) {
        void shell.openExternal(url)
      }
    }
  })

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function buildMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: isMac ? [{ role: 'close' }] : [{ role: 'quit' }],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        ...(isDev ? [{ role: 'toggleDevTools' as const }] : []),
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    ...(updatesSupported()
      ? [
          {
            label: 'Help',
            submenu: [
              {
                label: 'Check for Updates...',
                click: () => void checkForUpdates(true),
              },
              {
                label: 'About Flowify',
                click: () => {
                  void showMessage({
                    type: 'info',
                    title: 'About Flowify',
                    message: `Flowify ${app.getVersion()}`,
                    detail: 'A UML diagram editor with AI-powered assistance.',
                    buttons: ['OK'],
                  })
                },
              },
            ],
          },
        ]
      : []),
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, ...(isMac ? [{ role: 'zoom' as const }] : [{ role: 'close' as const }])],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// Single instance lock: focus the existing window instead of opening a second one.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    buildMenu()
    createWindow()
    initAutoUpdater()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (!isMac) {
      app.quit()
    }
  })
}
