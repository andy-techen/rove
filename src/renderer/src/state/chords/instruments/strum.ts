import { PITCH_CLASSES } from '@shared/units'
import { Chord, ChordSegment } from '../../../audio/music/chords'
import { ChordFeel, GuitarFeel, guitarFeel } from '../../song/project'
import { hashNoise } from '../../../audio/dsp/noise'
import { StrumEvent, StrumNote } from '../../../audio/music/guitar'
import { fretsOf } from './guitarShapes'
import { chordIndexAt } from '../chart/chart'
import {
  A_STRING,
  BRUSH_CHANCE,
  BRUSH_LEVEL,
  BRUSH_STRINGS,
  LOOSEN_STROKE_SEC,
  LOW_E,
  OPEN_STRINGS,
  PHRASE_BARS,
  PICK_STEP_BEATS,
  SEEDS_PER_BAR,
  STROKE_NOISE,
  STRUM_CHANGE_ACCENT,
  UP_STRUM_LOWEST_STRING,
  VARIATION
} from './constants'

/** What the strum pattern needs to know about the chart as it plays. */
export interface StrumTimeline {
  chords: ChordSegment[]
  secPerBeat: number
  beatsPerBar: number
  startSec: number
  endSec: number
}

/** The notes of a chord as a guitarist holds it, low string first. */
export function guitarNotes(chord: Chord): StrumNote[] {
  const notes = fretsOf(chord).flatMap((fret, string) =>
    fret < 0 ? [] : [{ string, midi: OPEN_STRINGS[string] + fret }]
  )
  if (chord.bass === undefined || chord.bass === chord.root) return notes
  // A slash chord: the bass note on whichever low string reaches it nearer the nut,
  // under the chord's notes on the strings above.
  const fretOn = (string: number): number =>
    ((((chord.bass ?? 0) - OPEN_STRINGS[string]) % PITCH_CLASSES) + PITCH_CLASSES) % PITCH_CLASSES
  const bassString = fretOn(LOW_E) <= fretOn(A_STRING) ? LOW_E : A_STRING
  const bass = { string: bassString, midi: OPEN_STRINGS[bassString] + fretOn(bassString) }
  return [bass, ...notes.filter((n) => n.string > bassString && n.midi > bass.midi)]
}

interface Step {
  /** Where in the bar, in beats from its first. */
  beat: number
  direction: 'down' | 'up'
  /** How hard, 0 to 1, before the accent on a chord change. */
  strength: number
  /**
   * How often an extra touch (a lift into the next bar) is played, 0 to 1. Unset for the
   * strokes that make the pattern, which are always played.
   */
  chance?: number
  /** The strings a step picks, from the chord's notes (low string first); unset, a strum. */
  strings?: (notes: StrumNote[], changed: boolean) => StrumNote[]
}

// "Strum": the classic down, down-up, up-down-up of campfire guitar, and its waltz-time
// cousin.
const STRUM: Record<number, Step[]> = {
  4: [
    { beat: 0, direction: 'down', strength: 0.85 },
    { beat: 1, direction: 'down', strength: 0.7 },
    { beat: 1.5, direction: 'up', strength: 0.5 },
    { beat: 2.5, direction: 'up', strength: 0.5 },
    { beat: 3, direction: 'down', strength: 0.7 },
    { beat: 3.5, direction: 'up', strength: 0.5 }
  ],
  3: [
    { beat: 0, direction: 'down', strength: 0.85 },
    { beat: 1, direction: 'down', strength: 0.65 },
    { beat: 1.5, direction: 'up', strength: 0.45 },
    { beat: 2, direction: 'down', strength: 0.65 },
    { beat: 2.5, direction: 'up', strength: 0.45 }
  ]
}

// "Gentle": for ballads, a soft strum left to ring on one and three (on one in waltz
// time), now and then lifting up into the next bar.
const GENTLE: Record<number, Step[]> = {
  4: [
    { beat: 0, direction: 'down', strength: 0.7 },
    { beat: 2, direction: 'down', strength: 0.55 },
    { beat: 3.5, direction: 'up', strength: 0.3, chance: 0.4 }
  ],
  3: [
    { beat: 0, direction: 'down', strength: 0.7 },
    { beat: 2.5, direction: 'up', strength: 0.3, chance: 0.4 }
  ]
}

// "Driving": for upbeat songs, the hand never stops: down on every beat, up on every
// half beat between.
const driving = (beatsPerBar: number): Step[] =>
  Array.from({ length: beatsPerBar / PICK_STEP_BEATS }, (_, k) => {
    const beat = k * PICK_STEP_BEATS
    return k % 2
      ? { beat, direction: 'up', strength: 0.45 }
      : { beat, direction: 'down', strength: beat ? 0.7 : 0.85 }
  })

/**
 * Which string a fingerpicked step plays: T is the thumb on the bass, 1 2 3 the fingers
 * on the top three strings of the chord, low to high.
 */
type Pick = 'T' | '1' | '2' | '3'

// "Fingerpick", T 1 2 1 3 1 2 1 in eighths: the thumb on the bass, then the fingers
// rolling over the top strings, as folk and ballad players do. Waltz time plays its
// first six.
const PICK: Record<number, Pick[]> = {
  4: ['T', '1', '2', '1', '3', '1', '2', '1'],
  3: ['T', '1', '2', '1', '3', '1']
}
// The thumb lands a little firmer than the fingers.
const PICK_LEVEL: Record<Pick, number> = { T: 0.9, '1': 0.6, '2': 0.6, '3': 0.65 }
// "Rolling": the bass, then a string at a time up the chord and back down, like a harp.
const ROLL_BASS_LEVEL = 0.85
const ROLL_LEVEL = 0.55

/** The note a step plucks, from the chord's notes (low string first). */
function pickedNote(notes: StrumNote[], pick: Pick): StrumNote | undefined {
  if (pick === 'T') return notes[0]
  const top = notes.slice(-3)
  return top[Number(pick) - 1] ?? top.at(-1)
}

/** The `step`th note of a roll up the chord from its bass and back down, over and over. */
function rolledNote(notes: StrumNote[], step: number): StrumNote | undefined {
  if (notes.length < 2) return notes[0]
  const turn = 2 * (notes.length - 1)
  const at = step % turn
  return notes[at < notes.length ? at : turn - at]
}

const halfBeats = (beatsPerBar: number): number[] =>
  Array.from({ length: beatsPerBar / PICK_STEP_BEATS }, (_, k) => k * PICK_STEP_BEATS)

function stepsFor(feel: GuitarFeel, beatsPerBar: number): Step[] {
  switch (feel) {
    case 'strum':
      return STRUM[beatsPerBar] ?? STRUM[4]
    case 'gentle':
      return GENTLE[beatsPerBar] ?? GENTLE[4]
    case 'driving':
      return driving(beatsPerBar)
    case 'pick':
      return (PICK[beatsPerBar] ?? PICK[4]).map((pick, i) => ({
        beat: i * PICK_STEP_BEATS,
        direction: 'down',
        strength: PICK_LEVEL[pick],
        // A new chord always starts on its bass, wherever in the pattern it lands.
        strings: (notes, changed) => [pickedNote(notes, changed ? 'T' : pick) ?? []].flat()
      }))
    case 'rolling':
      return halfBeats(beatsPerBar).map((beat, i) => ({
        beat,
        direction: 'down',
        strength: i ? ROLL_LEVEL : ROLL_BASS_LEVEL,
        strings: (notes, changed) => [rolledNote(notes, changed ? 0 : i) ?? []].flat()
      }))
  }
}

/** A strum's strings in the order the pick crosses them; up strums catch only the top. */
function strummed(notes: StrumNote[], direction: Step['direction'], brushed: boolean): StrumNote[] {
  const reached = brushed
    ? notes.slice(-BRUSH_STRINGS)
    : direction === 'up'
      ? notes.filter((n) => n.string >= UP_STRUM_LOWEST_STRING)
      : notes
  return direction === 'up' ? [...reached].reverse() : reached
}

// From −1..1 to 0..1.
const unit = (noise: number): number => (noise + 1) / 2

/**
 * Every strum or pick over a chart, in timeline seconds, each bar played its own way
 * (strummed unless `feels` says otherwise), and played like a person: each stroke a
 * little softer or harder and a touch either side of the beat, an up strum only brushed
 * now and then, a phrase's first bar played in full. Every stroke of the pattern plays. The variation comes from
 * each stroke's place, so a chart always renders the same, and the first stroke of every
 * bar and every new chord lands exactly on time.
 */
export function eventsFor(timeline: StrumTimeline, feels: ChordFeel[] = []): StrumEvent[] {
  const barSec = timeline.secPerBeat * timeline.beatsPerBar
  const bars = Math.round((timeline.endSec - timeline.startSec) / barSec)
  const events: StrumEvent[] = []
  let lastSegment = -1
  for (let bar = 0; bar < bars; bar++) {
    const barStart = timeline.startSec + bar * barSec
    const phraseStart = bar % PHRASE_BARS === 0
    const steps = stepsFor(guitarFeel(feels[bar] ?? 'strum'), timeline.beatsPerBar)
    steps.forEach((step, i) => {
      const onGrid = barStart + step.beat * timeline.secPerBeat
      const segment = chordIndexAt(timeline.chords, onGrid)
      const chord = timeline.chords[segment]?.chord
      if (!chord) return
      const changed = segment !== lastSegment
      lastSegment = segment
      const noise = (kind: keyof typeof STROKE_NOISE): number =>
        unit(hashNoise(bar * SEEDS_PER_BAR + i + STROKE_NOISE[kind]))
      // A phrase's first bar and a new chord's first stroke are always played in full.
      const free = !phraseStart && !changed
      if (step.chance !== undefined && free && noise('skip') >= step.chance) return
      const brushed =
        free && step.direction === 'up' && !step.strings && noise('brush') < BRUSH_CHANCE
      const all = guitarNotes(chord)
      const notes = step.strings
        ? step.strings(all, changed)
        : strummed(all, step.direction, brushed)
      if (!notes.length) return
      const accent = changed || (phraseStart && i === 0)
      const onTime = i === 0 || changed
      events.push({
        time: onTime ? onGrid : onGrid + (noise('time') * 2 - 1) * LOOSEN_STROKE_SEC,
        notes,
        velocity:
          (accent ? STRUM_CHANGE_ACCENT : step.strength) *
          (brushed ? BRUSH_LEVEL : 1) *
          (1 - VARIATION * noise('level')),
        direction: step.direction,
        newChord: changed
      })
    })
  }
  return events
}
