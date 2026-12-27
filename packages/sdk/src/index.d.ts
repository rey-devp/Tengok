export interface TengokOptions {
  key: string
  endpoint: string
  batchInterval?: number
  maxBatch?: number
  moveThrottle?: number
  scrollStep?: number
}

export function initTengok(options: TengokOptions): void
