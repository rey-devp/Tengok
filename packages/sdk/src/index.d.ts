export type TengokPlatform = 'web' | 'webview' | 'ios' | 'android' | (string & {})

export interface TengokOptions {
  key: string
  /** Collector endpoint. Defaults to same origin as the loaded script, then page origin. */
  endpoint?: string
  platform?: TengokPlatform
  appVersion?: string
  batchInterval?: number
  maxBatch?: number
  moveThrottle?: number
  scrollStep?: number
}

export interface TengokBridge {
  init(options: TengokOptions): void
  identify(info?: unknown): void
}

declare global {
  interface Window {
    TengokInit?: (options: TengokOptions) => void
    TengokBridge?: TengokBridge
  }
}

export function initTengok(options: TengokOptions): void
