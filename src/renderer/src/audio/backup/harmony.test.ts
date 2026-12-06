import { describe, expect, it } from 'vitest'
import { harmonyRatios, scaleStep } from './harmony'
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
