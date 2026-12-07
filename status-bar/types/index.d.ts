export type Gauges = {
  ctx?: number
  five?: number
  seven?: number
  cacheExpiresAt?: number | null
  isWarm: boolean
  now: number
}

declare module 'claude-code' {
  interface PluginState {
    'status-bar': { gauges: Gauges; busy: boolean; note: string; original: string | null }
  }
}
