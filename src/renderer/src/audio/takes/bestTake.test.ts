import { beforeAll, describe, expect, it } from 'vitest'
import { analysePitch } from '../pitch/pitch'
import { join, silence, voice } from '../../test/signals'
import { dbToGain } from '../dsp/units'
import { MATCHED_PEAK_MAX, MAX_LEVEL_MATCH_DB } from './constants'
import { bestTakeLines, chooseTakes, linesIn, type TakeAudio } from './bestTake'

const RATE = 24000
const A4 = 440
// Half a semitone sharp: as far from A as a note can be.
const SHARP = A4 * 2 ** (0.5 / 12)
const ALL_NOTES = Array.from({ length: 12 }, (_, i) => i)

/** Two lines of 0.6 s, each after 0.3 s of quiet, sung at these pitches (0 = not sung). */
const twoLines = (first: number, second: number) =>
  join(
    silence(0.3, RATE),
    first ? voice(first, 0.6, RATE) : silence(0.6, RATE),
    silence(0.4, RATE),
    second ? voice(second, 0.6, RATE) : silence(0.6, RATE),
    silence(0.3, RATE)
  )

async function take(file: string, samples: Float32Array): Promise<TakeAudio> {
  const to = samples.length / RATE
  const pitch = await analysePitch(samples, RATE)
  return { file, origin: 0, from: 0, to, samples, sampleRate: RATE, pitch, scale: ALL_NOTES }
}

let sharpThenTrue: TakeAudio
let trueThenSharp: TakeAudio
let trueThenSilent: TakeAudio
beforeAll(async () => {
  sharpThenTrue = await take('a.wav', twoLines(SHARP, A4))
  trueThenSharp = await take('b.wav', twoLines(A4, SHARP))
  trueThenSilent = await take('c.wav', twoLines(A4, 0))
})
const window = { from: 0, to: 2.2 }

describe('linesIn', () => {
  it('cuts halfway through each pause, from the start of the stretch to its end', () => {
    const lines = linesIn(window, [sharpThenTrue])
    expect(lines.map((l) => [l.from, l.to])).toEqual([
      [0, expect.closeTo(1.1, 1)],
      [expect.closeTo(1.1, 1), 2.2]
    ])
  })

  it('joins a line too short to choose a take for to the neighbour it sits closest to', async () => {
    // A line, a short sound 0.3 s after it, then the next line 0.6 s later.
    const blip = join(
      silence(0.3, RATE),
      voice(A4, 1, RATE),
      silence(0.3, RATE),
      voice(A4, 0.2, RATE),
      silence(0.6, RATE),
      voice(A4, 1, RATE),
      silence(0.3, RATE)
    )
    const lines = linesIn({ from: 0, to: 3.7 }, [await take('blip.wav', blip)])
    expect(lines.map((l) => [l.from, l.to])).toEqual([
      [0, expect.closeTo(2.1, 1)],
      [expect.closeTo(2.1, 1), 3.7]
    ])
  })
})

describe('bestTakeLines', () => {
  it('takes each line from the take that sang it in tune', () => {
    const picked = bestTakeLines([sharpThenTrue, trueThenSharp], window).lines
    expect(picked.map((l) => l.file)).toEqual(['b.wav', 'a.wav'])
  })

  it('never picks a take for a line it didn’t sing', () => {
    const picked = bestTakeLines([trueThenSilent, sharpThenTrue], window).lines
    expect(picked.map((l) => l.file)).toEqual(['c.wav', 'a.wav'])
  })

  const sungAt = (file: string, level: number) =>
    take(
      file,
      twoLines(A4, A4).map((s) => s * level)
    )

  it.each([
    ['to the newest take’s level', 0.7, 1 / 0.7],
    ['by no more than the most it matches', 0.1, dbToGain(MAX_LEVEL_MATCH_DB)]
  ])('turns a quieter take up %s', async (_, level, gain) => {
    const { gains } = bestTakeLines(
      [await sungAt('old.wav', level), await sungAt('new.wav', 1)],
      window
    )
    expect(gains).toEqual({ 'old.wav': expect.closeTo(gain, 2), 'new.wav': 1 })
  })

  it('never turns a take up past the headroom it has', async () => {
    const old = await sungAt('old.wav', 2)
    const { gains } = bestTakeLines([old, await sungAt('new.wav', 2.8)], window)
    const peak = Math.max(...old.samples.map(Math.abs))
    expect(gains['old.wav'] * peak).toBeCloseTo(MATCHED_PEAK_MAX, 3)
  })
})

describe('chooseTakes', () => {
  it.each([
    [
      'the best of each line when it’s worth the join',
      [
        [1, 0],
        [0, 1]
      ],
      0.3,
      [0, 1]
    ],
    [
      'one take when a join gains too little',
      [
        [1, 0.9],
        [0.9, 1]
      ],
      0.3,
      [0, 0]
    ],
    [
      'around a take that can’t sing a line',
      [
        [null, 1],
        [0.2, 0]
      ],
      0.3,
      [1, 1]
    ],
    ['nothing for a line no take sang', [[1], [null], [1]], 0.3, [0, -1, 0]]
  ])('picks %s', (_, scores, cost, picks) => {
    expect(chooseTakes(scores as (number | null)[][], cost)).toEqual(picks)
  })
})
