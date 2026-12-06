import { describe, expect, it } from 'vitest'
import { analysePitch, hzToMidi } from './pitch'
import { shiftVoice } from './psola'
import { fft } from '../dsp/fft'
import { median } from '../dsp/stats'
import { vowel } from '../../test/signals'

const SR = 24000
const SUNG_HZ = 180
const FIRST_FORMANT_HZ = 500

const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)

/**
 * Where the vowel's first resonance sits: the centre of the sound's weight across the
 * harmonics around it.
 */
function firstFormant(x: Float32Array) {
  const n = 8192
  const re = Float64Array.from(
    { length: n },
    (_, i) => x[SR / 10 + i] * Math.sin((Math.PI * i) / n) ** 2
  )
  const im = new Float64Array(n)
  fft(re, im)
  let [sum, weighted] = [0, 0]
  for (let k = Math.round((300 * n) / SR); k < (1000 * n) / SR; k++) {
    const m = Math.hypot(re[k], im[k])
    sum += m
    weighted += m * ((k * SR) / n)
  }
  return weighted / sum
}

async function shifted(semitones: number) {
  const sung = vowel(SUNG_HZ, 0.8, [FIRST_FORMANT_HZ, 1500], SR)
  const track = await analysePitch(sung, SR)
  const ratios = new Float32Array(track.f0.length).fill(2 ** (semitones / 12))
  return { sung, out: shiftVoice(sung, SR, track.hopSec, ratios, track.f0) }
}

describe('shiftVoice', () => {
  it.each([4, -4, 3, -3])('sings %i semitones away in the same voice', async (semitones) => {
    const { sung, out } = await shifted(semitones)
    const { f0 } = await analysePitch(out, SR)
    const middle = Array.from(f0.subarray(f0.length / 4, (f0.length * 3) / 4)).map(hzToMidi)
    expect(median(middle)).toBeCloseTo(hzToMidi(SUNG_HZ) + semitones, 0)
    // The resonance moves well under half as far as the note: it stays the singer's.
    const moved = Math.abs(Math.log2(firstFormant(out) / firstFormant(sung)))
    expect(moved).toBeLessThan(Math.abs(semitones) / 12 / 2)
    expect(rms(out) / rms(sung)).toBeGreaterThan(0.8)
    expect(rms(out) / rms(sung)).toBeLessThan(1.25)
  })
})
