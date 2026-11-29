import { describe, expect, it } from 'vitest'
import { EXPORT_DEFAULTS, parseExportPrefs } from './exporting'

describe('parseExportPrefs', () => {
  it('keeps each saved choice and falls back to the default for the rest', () => {
    expect(parseExportPrefs({ quality: 'smaller', font: 'comic' })).toEqual({
      ...EXPORT_DEFAULTS,
      quality: 'smaller'
    })
    expect(parseExportPrefs({ quality: 'huge', font: 'typewriter' })).toEqual({
      ...EXPORT_DEFAULTS,
      font: 'typewriter'
    })
    expect(parseExportPrefs(null)).toEqual(EXPORT_DEFAULTS)
  })
})
