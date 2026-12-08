import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BACKUP_VOICES, backupBuffer, canSing } from './backupVoice'
import { SongKey } from '../pitch/key'
import { seededNoise } from '../dsp/noise'
import { bufferOf, voice } from '../../test/signals'

const SR = 24000
const C_MAJOR: SongKey = { tonic: 0, mode: 'major' }

// jsdom has no Web Audio; renders only need somewhere to put their channels.
class FakeAudioBuffer {
  readonly sampleRate: number
  readonly length: number
  private channels: Float32Array[]
  constructor({ length, sampleRate, numberOfChannels }: AudioBufferOptions) {
    this.sampleRate = sampleRate
    this.length = length
    this.channels = Array.from({ length: numberOfChannels ?? 1 }, () => new Float32Array(length))
  }
  get numberOfChannels() {
    return this.channels.length
  }
  getChannelData(ch: number) {
    return this.channels[ch]
  }
  copyToChannel(data: Float32Array, ch: number) {
    this.channels[ch].set(data)
  }
}
beforeAll(() => vi.stubGlobal('AudioBuffer', FakeAudioBuffer))

const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)

/** How many seconds `late` trails `early`, found by where they line up best. */
function lag(early: Float32Array, late: Float32Array, maxSec = 0.04) {
  let best = 0
  let bestScore = -Infinity
  for (let d = 0; d < maxSec * SR; d++) {
    let score = 0
    for (let i = d; i < late.length; i++) score += late[i] * early[i - d]
    if (score > bestScore) [best, bestScore] = [d, score]
  }
  return best / SR
}

const sing = async (take: Float32Array, as: (typeof BACKUP_VOICES)[number], variant = 0) =>
  (await backupBuffer(bufferOf(take, SR), as, C_MAJOR, variant)).getChannelData(0)

describe('a double', () => {
  const noise = seededNoise(3)
  const take = Float32Array.from({ length: SR / 4 }, () => 0.3 * noise())

  it('comes in a little late, at a different lateness for each backup', async () => {
    const first = lag(take, await sing(take, 'same', 0))
    const second = lag(take, await sing(take, 'same', 1))
    for (const late of [first, second]) {
      expect(late).toBeGreaterThanOrEqual(0.014)
      expect(late).toBeLessThanOrEqual(0.036)
    }
    expect(Math.abs(first - second)).toBeGreaterThan(0.003)
  })

  it('is as loud as the lead', async () => {
    const sung = voice(220, 0.5, SR)
    const double = await sing(sung, 'same')
    expect(rms(double.subarray(SR / 20)) / rms(sung.subarray(SR / 20))).toBeCloseTo(1, 2)
  })
})

describe('which backups can be sung', () => {
  it.each([
    ['same', null, true],
    ['above', null, false],
    ['below', null, false],
    ['above', C_MAJOR, true]
  ] as const)('%s with key %o: %s', (as, key, can) => {
    expect(canSing(as, key)).toBe(can)
  })
})
