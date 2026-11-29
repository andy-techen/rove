import { describe, expect, it, vi } from 'vitest'
import { encodeMp3 } from './mp3'
import { tone as toneAt } from '../../test/signals'

const RATE = 48000
const tone = toneAt(440, 1, 0.3, RATE)
const BYTES_PER_KBPS_SECOND = 125

describe('encodeMp3', () => {
  it.each([320, 192])('encodes a second of stereo at about %i kbps', async (kbps) => {
    const progress = vi.fn()
    const mp3 = await encodeMp3([tone, tone], RATE, kbps, progress)
    // MPEG audio frames start with an 11-bit sync word.
    expect(mp3[0]).toBe(0xff)
    expect(mp3[1] & 0xe0).toBe(0xe0)
    const expected = kbps * BYTES_PER_KBPS_SECOND
    expect(mp3.length).toBeGreaterThan(expected * 0.85)
    expect(mp3.length).toBeLessThan(expected * 1.25)
    expect(progress).toHaveBeenLastCalledWith(1)
  })
})
