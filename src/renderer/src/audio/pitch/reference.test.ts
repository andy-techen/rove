import { describe, expect, it } from 'vitest'
import { detectReference } from './reference'
import { midiToHz } from './pitch'

const SR = 24000

/** A few chords' worth of notes as plucked-ish tones, all `cents` away from concert pitch. */
function music(cents: number): Float32Array {
  const notes = [48, 55, 60, 64, 67, 69, 72, 76]
  const per = Math.round(0.4 * SR)
  const out = new Float32Array(notes.length * per)
  notes.forEach((note, n) => {
    const hz = midiToHz(note + cents / 100)
    for (let i = 0; i < per; i++) {
      const t = (2 * Math.PI * hz * i) / SR
      out[n * per + i] = 0.2 * Math.sin(t) + 0.1 * Math.sin(2 * t) + 0.05 * Math.sin(3 * t)
    }
  })
  return out
}

describe("the music's tuning", () => {
  it.each([0, 30, -20, 45])('hears music tuned %i cents from concert pitch', async (cents) => {
    const semitones = await detectReference([{ channels: [music(cents)], sampleRate: SR }])
    expect(semitones * 100).toBeCloseTo(cents, -1)
  })
})
