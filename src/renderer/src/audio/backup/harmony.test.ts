import { describe, expect, it } from 'vitest'
import { harmonyNotes, scaleStep } from './harmony'
import { NotesPlaying, chordNotes } from '../music/chords'
import { scaleOf } from '../pitch/key'
import { midiToHz } from '../pitch/pitch'

const C_KEY = { tonic: 0, mode: 'major' } as const
const C_MAJOR = scaleOf(C_KEY)
const A_MINOR = scaleOf({ tonic: 9, mode: 'minor' })
const HOP = 0.01

const hold = (midi: number, sec: number) => Array<number>(Math.round(sec / HOP)).fill(midi)
const slide = (from: number, to: number, sec: number) => {
  const n = Math.round(sec / HOP)
  return Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n)
}
/** The guide's notes for a lead sung as `sung` (MIDI notes, 0 for a breath). */
const guideFor = (sung: number[], steps = 2, music: NotesPlaying[] = []) =>
  harmonyNotes(
    { hopSec: HOP, f0: Float32Array.from(sung, (m) => (m ? midiToHz(m) : 0)) },
    C_KEY,
    steps,
    music
  )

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

describe('the harmony guide', () => {
  it('plays the third above each note the lead holds, from where its line starts', () => {
    // A held C, a breath, then a held E.
    const notes = guideFor([...hold(60, 0.4), ...hold(0, 0.1), ...hold(64, 0.4)])
    expect(notes.map((n) => n.midi)).toEqual([64, 67])
    expect(notes[0].start).toBeCloseTo(0, 2)
    expect(notes[1].start).toBeCloseTo(0.5, 2)
    expect(notes[1].end).toBeCloseTo(0.9, 2)
  })

  it('moves to the next note where the lead leaves the last one', () => {
    const notes = guideFor([...hold(60, 0.4), ...slide(60, 64, 0.2), ...hold(64, 0.4)])
    expect(notes.map((n) => n.midi)).toEqual([64, 67])
    expect(notes[0].end).toBe(notes[1].start)
    expect(notes[1].start).toBeGreaterThan(0.3)
    expect(notes[1].start).toBeLessThan(0.45)
  })

  it('plays the third below for a harmony under the lead', () => {
    expect(guideFor(hold(64, 0.4), -2).map((n) => n.midi)).toEqual([60])
  })

  it('holds one note through a blip in the lead', () => {
    const notes = guideFor([...hold(60, 0.3), ...hold(61.5, 0.05), ...hold(60, 0.3)])
    expect(notes.map((n) => n.midi)).toEqual([64])
    expect(notes[0].end).toBeCloseTo(0.65, 2)
  })

  it('plays nothing under a phrase that never settles on a note', () => {
    expect(guideFor([...slide(64, 57, 0.15), ...slide(57, 66, 0.18)])).toEqual([])
  })
})

describe('the harmony guide with the music', () => {
  const F = chordNotes({ root: 5, quality: 'major' })
  const G = chordNotes({ root: 7, quality: 'major' })
  // One held note, 0.4 s long, over one stretch of music.
  const over = (midi: number, strength: number[], steps: number) =>
    guideFor(hold(midi, 0.4), steps, [{ start: 0, end: 1, strength }])[0].midi - midi

  it.each([
    ['a C over F plays F above, not an E that rubs against it', 60, F, 2, 5],
    ['a D over G plays F above, the third in the key', 62, G, 2, 3],
    ['a G over G plays B above', 67, G, 2, 4],
    ['an A over F plays F below', 69, F, -2, -4],
    ['a C over F plays A below', 72, F, -2, -3]
  ] as const)('%s', (_, midi, strength, steps, interval) => {
    expect(over(midi, strength, steps)).toBe(interval)
  })

  it('keeps to the third in the key where the music plays the fourth louder', () => {
    // Under an E, the music plays A loudly and G softly: the G above sits with it.
    const heard = [0, 0, 0.3, 0, 0.4, 0, 0, 0.2, 0, 1, 0, 0]
    expect(over(64, heard, 2)).toBe(3)
  })

  it('never plays a tritone from the lead, even where the third rubs', () => {
    // A B over Ab: the G below rubs against its Ab, but the F under that is a tritone.
    const Ab = chordNotes({ root: 8, quality: 'major' })
    expect(over(71, Ab, -2)).toBe(-4)
  })
})
