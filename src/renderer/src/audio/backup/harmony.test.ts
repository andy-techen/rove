import { describe, expect, it } from 'vitest'
import { harmonyRatios, scaleStep } from './harmony'
import { chordNotes } from '../music/chords'
import { scaleOf } from '../pitch/key'
import { midiToHz } from '../pitch/pitch'
import { SEMITONES_PER_OCTAVE } from '@shared/units'

const C_MAJOR = scaleOf({ tonic: 0, mode: 'major' })
const A_MINOR = scaleOf({ tonic: 9, mode: 'minor' })
const HOP = 0.01
const semitonesOf = (ratio: number) => SEMITONES_PER_OCTAVE * Math.log2(ratio)

describe('scale steps', () => {
  it.each([
    ['C up a third to E', 60, C_MAJOR, 2, 64],
    ['E up a third to G', 64, C_MAJOR, 2, 67],
    ['B up a third into the next octave', 71, C_MAJOR, 2, 74],
    ['D down a third into the octave below', 62, C_MAJOR, -2, 59],
    ['A up a minor third in A minor', 69, A_MINOR, 2, 72]
  ])('%s', (_, note, scale, steps, expected) => {
    expect(scaleStep(note, scale, steps)).toBe(expected)
  })
})

describe('harmony intervals', () => {
  // A held C, a breath, then a held E: a major third, then a minor one.
  const sung = [...Array(40).fill(60), ...Array(10).fill(0), ...Array(40).fill(64)]
  const track = { hopSec: HOP, f0: Float32Array.from(sung, (m) => (m ? midiToHz(m) : 0)) }
  const intervals = Array.from(harmonyRatios(track, { tonic: 0, mode: 'major' }, 2), semitonesOf)

  it('moves each note by its own third', () => {
    expect(intervals[10]).toBeCloseTo(4, 3)
    expect(intervals[80]).toBeCloseTo(3, 3)
  })

  it('eases from one interval to the next without a step', () => {
    const steps = intervals.slice(1).map((s, i) => Math.abs(s - intervals[i]))
    expect(Math.max(...steps)).toBeLessThan(0.5)
  })
})

describe('harmony with the music', () => {
  const F = chordNotes({ root: 5, quality: 'major' })
  const G = chordNotes({ root: 7, quality: 'major' })
  // One held note, 0.4 s long, over one stretch of music.
  const over = (midi: number, strength: number[], steps: number) => {
    const track = { hopSec: HOP, f0: new Float32Array(40).fill(midiToHz(midi)) }
    const music = [{ start: 0, end: 1, strength }]
    return semitonesOf(harmonyRatios(track, { tonic: 0, mode: 'major' }, steps, music)[20])
  }

  it.each([
    ['a C over F sings F above, not an E that rubs against it', 60, F, 2, 5],
    ['a D over G sings F above, the third in the key', 62, G, 2, 3],
    ['a G over G sings B above', 67, G, 2, 4],
    ['an A over F sings F below', 69, F, -2, -4],
    ['a C over F sings A below', 72, F, -2, -3]
  ] as const)('%s', (_, midi, strength, steps, interval) => {
    expect(over(midi, strength, steps)).toBeCloseTo(interval, 3)
  })

  it('keeps to the third in the key where the music plays the fourth louder', () => {
    // Under an E, the music plays A loudly and G softly: the G above sits with it.
    const heard = [0, 0, 0.3, 0, 0.4, 0, 0, 0.2, 0, 1, 0, 0]
    expect(over(64, heard, 2)).toBeCloseTo(3, 3)
  })

  it('never sings a tritone from the lead, even where the third rubs', () => {
    // A B over Ab: the G below rubs against its Ab, but the F under that is a tritone.
    const Ab = chordNotes({ root: 8, quality: 'major' })
    expect(over(71, Ab, -2)).toBeCloseTo(-4, 3)
  })

  it('follows the key where no chord is playing', () => {
    const track = { hopSec: HOP, f0: new Float32Array(40).fill(midiToHz(60)) }
    const ratios = harmonyRatios(track, { tonic: 0, mode: 'major' }, 2, [])
    expect(semitonesOf(ratios[20])).toBeCloseTo(4, 3)
  })
})

describe('harmony in tune', () => {
  it('sings its own note in tune with the music when the lead is a little flat', () => {
    // A C sung 30 cents flat: the E above is sung right on the E.
    const track = { hopSec: HOP, f0: new Float32Array(40).fill(midiToHz(59.7)) }
    const ratios = harmonyRatios(track, { tonic: 0, mode: 'major' }, 2)
    expect(59.7 + semitonesOf(ratios[20])).toBeCloseTo(64, 2)
  })
})

describe('harmony with a lead that moves', () => {
  const C_KEY = { tonic: 0, mode: 'major' } as const
  const hold = (midi: number, sec: number) => Array<number>(Math.round(sec / HOP)).fill(midi)
  const slide = (from: number, to: number, sec: number) => {
    const n = Math.round(sec / HOP)
    return Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n)
  }
  /** The harmony's pitch at each hop, for a lead sung as `sung` (MIDI notes). */
  const harmonyOf = (sung: number[], steps = 2) => {
    const track = { hopSec: HOP, f0: Float32Array.from(sung, midiToHz) }
    return Array.from(harmonyRatios(track, C_KEY, steps), (r, i) => sung[i] + semitonesOf(r))
  }

  it('slides to the next note as the lead slides, taking as long as the lead does', () => {
    // C, a fifth of a second sliding up to E, then E: the harmony goes E to G with it.
    const sung = [...hold(60, 0.4), ...slide(60, 64, 0.2), ...hold(64, 0.4)]
    const harmony = harmonyOf(sung)
    expect(harmony[20]).toBeCloseTo(64, 1)
    expect(harmony[50]).toBeCloseTo(65.5, 0)
    expect(harmony[80]).toBeCloseTo(67, 1)
  })

  it('finds the note a scoop lands on, and scoops up to its harmony with the lead', () => {
    // Up from G to E in a quarter second, then E held: the G above E, reached from below.
    const sung = [...slide(55, 64, 0.25), ...hold(64, 0.3)]
    const harmony = harmonyOf(sung)
    expect(harmony.at(-10)).toBeCloseTo(67, 1)
    expect(harmony[5] - sung[5]).toBeCloseTo(3, 1)
  })

  it('moves with a phrase that never settles on a note, never crossing the lead', () => {
    // A third of a second swooping down from E to A and back up past E.
    const sung = [...slide(64, 57, 0.15), ...slide(57, 66, 0.18)]
    const harmony = harmonyOf(sung)
    const gaps = harmony.map((h, i) => h - sung[i])
    expect(Math.min(...gaps)).toBeGreaterThan(2)
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.5)
  })

  it('stays on its note through a blip in the lead', () => {
    // A held C with a twentieth of a second jumped a semitone and a half sharp.
    const sung = [...hold(60, 0.3), ...hold(61.5, 0.05), ...hold(60, 0.3)]
    const harmony = harmonyOf(sung)
    expect(Math.max(...harmony) - Math.min(...harmony)).toBeLessThan(0.3)
  })

  it('holds one note while the lead hovers between two', () => {
    // A lead between E and F for a second, wavering a third of a semitone 4 times a second.
    const sung = Array.from(
      { length: 100 },
      (_, i) => 64.5 + 0.3 * Math.sin((2 * Math.PI * 4 * i) / 100)
    )
    const harmony = harmonyOf(sung)
    expect(Math.max(...harmony) - Math.min(...harmony)).toBeLessThan(0.5)
  })
})
