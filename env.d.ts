/// <reference types="vite/client" />

interface FlowifyDesktopBridge {
  isDesktop: true
  platform: string
  versions: {
    electron: string
    chrome: string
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
