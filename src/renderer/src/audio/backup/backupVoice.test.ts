import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BACKUP_VOICES, backupBuffer, canSing } from './backupVoice'
import { analysePitch, hzToMidi, midiToHz } from '../pitch/pitch'
import { SongKey } from '../pitch/key'
import { seededNoise } from '../dsp/noise'
import { median } from '../dsp/stats'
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

/** The pitch (MIDI) sung through the middle of a take, hop by hop. */
async function sungMiddle(samples: Float32Array) {
  const { f0 } = await analysePitch(samples, SR)
  return Array.from(f0.subarray(f0.length / 4, (f0.length * 3) / 4)).map(hzToMidi)
}

/** A sung note of `midi` with vibrato `depth` semitones either side, 5.5 times a second. */
function vibrato(midi: number, depth: number, seconds: number) {
  let phase = 0
  return Float32Array.from({ length: seconds * SR }, (_, i) => {
    phase += (2 * Math.PI * midiToHz(midi + depth * Math.sin((2 * Math.PI * 5.5 * i) / SR))) / SR
    return 0.25 * Math.sin(phase) + 0.12 * Math.sin(2 * phase)
  })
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

describe('a harmony', () => {
  it.each([
    ['above', 60, 64],
    ['above', 64, 67],
    ['below', 64, 60]
  ] as const)('%s a sung %i in C major sings %i', async (as, sung, harmony) => {
    const pitches = await sungMiddle(await sing(voice(midiToHz(sung), 0.6, SR), as))
    // Within a tenth of a semitone: closer than anyone hears.
    expect(Math.abs(median(pitches) - harmony)).toBeLessThan(0.1)
  })

  it('keeps the vibrato, sung a little straighter than the lead', async () => {
    const pitches = await sungMiddle(await sing(vibrato(64, 0.4, 0.8), 'above'))
    expect(median(pitches)).toBeCloseTo(67, 0)
    const swing = Math.max(...pitches) - Math.min(...pitches)
    expect(swing).toBeGreaterThan(0.25)
    expect(swing).toBeLessThan(0.6)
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
