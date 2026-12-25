/// <reference types="vite/client" />

type FlowifyUpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

interface FlowifyUpdateStatus {
  state: FlowifyUpdateState
  currentVersion: string
  availableVersion?: string
  percent?: number
  error?: string
}

interface FlowifyDesktopBridge {
  isDesktop: true
  platform: string
  versions: {
    electron: string
    chrome: string
  }
  updates: {
    getStatus: () => Promise<FlowifyUpdateStatus>
    check: () => Promise<FlowifyUpdateStatus>
    download: () => Promise<FlowifyUpdateStatus>
    install: () => Promise<boolean>
    onStatus: (listener: (status: FlowifyUpdateStatus) => void) => () => void
  }
}

interface Window {
  flowify?: FlowifyDesktopBridge
}

declare module 'splitpanes' {
  import type { DefineComponent } from 'vue'

  export const Splitpanes: DefineComponent<{
    horizontal?: boolean
    pushOtherPanes?: boolean
    dblClickSplitter?: boolean
    firstSplitter?: boolean
  }>

  export const Pane: DefineComponent<{
    size?: number
    minSize?: number
    maxSize?: number
  }>
}
