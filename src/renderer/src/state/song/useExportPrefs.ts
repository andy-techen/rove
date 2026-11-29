import { useEffect, useState } from 'react'
import { EXPORT_DEFAULTS, ExportPrefs } from '@shared/preferences/exporting'

/** The latest prefs the preload holds, which it hands over at once on subscribing. */
function currentPrefs(): ExportPrefs {
  let prefs = EXPORT_DEFAULTS
  window.api.onExportPrefs((latest) => (prefs = latest))()
  return prefs
}

/**
 * How exports come out, and a way to change it. Read from the first render, so the export
 * dialog's video starts in the singer's font rather than switching to it a moment later.
 */
export function useExportPrefs(): {
  prefs: ExportPrefs
  setPrefs(next: Partial<ExportPrefs>): void
} {
  const [prefs, setPrefs] = useState<ExportPrefs>(currentPrefs)
  useEffect(() => window.api.onExportPrefs(setPrefs), [])
  return { prefs, setPrefs: (next) => void window.api.setExportPrefs(next) }
}
