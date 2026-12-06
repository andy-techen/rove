import { describe, expect, it } from 'vitest'
import { rideLines } from './ride'
import { join, silence, tone } from '../../test/signals'
import { gainToDb } from '../dsp/units'

const RATE = 12000
const rmsDb = (x: Float32Array, fromSec: number, toSec: number): number => {
  const part = x.subarray(Math.round(fromSec * RATE), Math.round(toSec * RATE))
  return gainToDb(Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length))
}
// A strong line, a pause, then a line sung 14 dB softer.
const lines = join(tone(220, 2, 0.5, RATE), silence(1, RATE), tone(220, 2, 0.1, RATE))

describe('rideLines', () => {
  it('brings a soft line and a strong one toward each other', () => {
    const ridden = rideLines(lines, RATE, 8)
    const before = rmsDb(lines, 0.5, 1.5) - rmsDb(lines, 3.5, 4.5)
    const after = rmsDb(ridden, 0.5, 1.5) - rmsDb(ridden, 3.5, 4.5)
    expect(after).toBeLessThan(before / 2)
  })

  it('never moves a line further than asked', () => {
    const ridden = rideLines(lines, RATE, 2)
    expect(Math.abs(rmsDb(ridden, 3.5, 4.5) - rmsDb(lines, 3.5, 4.5))).toBeLessThan(2.1)
  })

  it('leaves the take alone when asked for no levelling', () => {
    expect(Array.from(rideLines(lines, RATE, 0))).toEqual(Array.from(lines))
  })
})
