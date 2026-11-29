// How exports come out unless the singer changes them (Settings ▸ Exports).
import { DEFAULT_FONT, FontId, isFontId } from '../videoFonts'

/** `smaller` trades a little sound and picture for files that send and upload easily. */
export const EXPORT_QUALITIES = ['best', 'smaller'] as const
export type ExportQuality = (typeof EXPORT_QUALITIES)[number]

export interface ExportPrefs {
  quality: ExportQuality
  /** What a video's new words and lyrics start in. */
  font: FontId
}

export const EXPORT_DEFAULTS: ExportPrefs = { quality: 'best', font: DEFAULT_FONT }

export const EXPORT_PREFS_CHANNELS = {
  set: 'exportPrefs:set',
  changed: 'exportPrefs:changed'
} as const

const isQuality = (raw: unknown): raw is ExportQuality =>
  (EXPORT_QUALITIES as readonly unknown[]).includes(raw)

/** Stored or sent choices, each falling back to its default. */
export function parseExportPrefs(raw: unknown): ExportPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof ExportPrefs, unknown>
  >
  return {
    quality: isQuality(r.quality) ? r.quality : EXPORT_DEFAULTS.quality,
    font: isFontId(r.font) ? r.font : EXPORT_DEFAULTS.font
  }
}
