// Clearing what Rove keeps outside the songs folder, from Rove ▸ Settings ▸ Storage.

export const APP_DATA_CHANNELS = {
  clearCache: 'appData:clearCache',
  clearAll: 'appData:clearAll',
  cacheSize: 'appData:cacheSize'
} as const

/** A size sent over IPC, in bytes; anything else counts as nothing. */
export const parseBytes = (raw: unknown): number =>
  typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : 0
