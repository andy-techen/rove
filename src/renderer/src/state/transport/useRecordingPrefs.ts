import { useEffect, useState } from 'react'
import { AfterTake, RECORDING_DEFAULTS, RecordingPrefs } from '@shared/preferences/recording'

/** What Rove does after each take, and a way to change it. */
export function useRecordingPrefs(): {
  prefs: RecordingPrefs
  setPref(key: AfterTake, on: boolean): void
} {
  const [prefs, setPrefs] = useState<RecordingPrefs>(RECORDING_DEFAULTS)
  useEffect(() => window.api.onRecordingPrefs(setPrefs), [])
  return { prefs, setPref: (key, on) => void window.api.setRecordingPref(key, on) }
}
