// What Rove does for the singer after each take (Settings ▸ Recording).

export const AFTER_TAKE = ['lineUp', 'syncHarmony', 'polish'] as const
export type AfterTake = (typeof AFTER_TAKE)[number]
export type RecordingPrefs = Record<AfterTake, boolean>

/**
 * Lining up is on: a take that lands late sounds wrong to anyone. Syncing a harmony is
 * offered instead, so the singer hears it first; polishing would reset knobs they set.
 */
export const RECORDING_DEFAULTS: RecordingPrefs = {
  lineUp: true,
  syncHarmony: false,
  polish: false
}

export const RECORDING_CHANNELS = {
  set: 'recording:set',
  changed: 'recording:changed'
} as const

export const isAfterTake = (raw: unknown): raw is AfterTake =>
  (AFTER_TAKE as readonly unknown[]).includes(raw)

/** Stored or sent choices, each falling back to its default. */
export function parseRecordingPrefs(raw: unknown): RecordingPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<AfterTake, unknown>>
  const pick = (key: AfterTake): boolean =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : RECORDING_DEFAULTS[key]
  return { lineUp: pick('lineUp'), syncHarmony: pick('syncHarmony'), polish: pick('polish') }
}
