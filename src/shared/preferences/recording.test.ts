import { describe, expect, it } from 'vitest'
import { RECORDING_DEFAULTS, parseRecordingPrefs } from './recording'

describe('parseRecordingPrefs', () => {
  it('keeps each saved choice and falls back to the default for the rest', () => {
    expect(parseRecordingPrefs({ lineUp: false, polish: 'yes' })).toEqual({
      ...RECORDING_DEFAULTS,
      lineUp: false
    })
    expect(parseRecordingPrefs(null)).toEqual(RECORDING_DEFAULTS)
  })
})
