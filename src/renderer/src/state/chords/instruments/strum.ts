import { PITCH_CLASSES } from '@shared/units'
import { Chord, ChordSegment } from '../../../audio/music/chords'
import { ChordFeel, GuitarFeel, guitarFeel } from '../../song/project'
import { StrumEvent, StrumNote } from '../../../audio/music/guitar'
import { fretsOf } from './guitarShapes'
import { GOLDEN } from '../../../audio/music/constants'
import {
  A_STRING,
  CHANGE_STRENGTH,
  CHOP_BEATS,
  LOW_E,
  LOW_STRUM_STRINGS,
  OPEN_STRINGS,
  PALM_MUTE_BEATS,
  PICK_STEP_BEATS,
  SAME_STROKE_BEATS,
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

/** Which of a chord's strings a stroke catches. */
type Reach = 'all' | 'low' | 'high'

interface Step {
  /** Where in the bar, in beats from its first. */
  beat: number
  direction: 'down' | 'up'
  /** How hard, 0 to 1, before the accent on a chord change. */
  strength: number
  /** Which strings it catches; unset, a down strum takes them all and an up the top ones. */
  reach?: Reach
  /** Beats until the hand stops the strings: a chop or a palm-muted chug. Unset rings on. */
  holdBeats?: number
}

const down = (beat: number, strength: number, more: Partial<Step> = {}): Step => ({
  beat,
  direction: 'down',
  strength,
  ...more
})
const up = (beat: number, strength: number, more: Partial<Step> = {}): Step => ({
  beat,
  direction: 'up',
  strength,
  ...more
})
const chug = (beat: number): Step =>
  down(beat, beat % 1 ? 0.5 : 0.75, { holdBeats: PALM_MUTE_BEATS })
const chop = (beat: number, strength: number): Step => up(beat, strength, { holdBeats: CHOP_BEATS })

/**
 * The strummed feels, bar by bar in fours and threes. The beat is always firmer than
 * the strokes between, so the pulse is clear.
 */
const PATTERNS: Record<Exclude<GuitarFeel, 'pick'>, Record<number, Step[]>> = {
  // The classic down, down-up, up-down-up of campfire guitar.
  strum: {
    4: [down(0, 0.9), down(1, 0.7), up(1.5, 0.45), up(2.5, 0.5), down(3, 0.7), up(3.5, 0.45)],
    3: [down(0, 0.9), down(1, 0.65), up(1.5, 0.4), down(2, 0.65), up(2.5, 0.4)]
  },
  // A slow song's guitar: one full strum left to ring, and a softer one halfway.
  gentle: {
    4: [down(0, 0.8), down(2, 0.5)],
    3: [down(0, 0.8)]
  },
  // Driving eighths, every one down and damped by the palm: rock and upbeat pop.
  drive: {
    4: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map(chug),
    3: [0, 0.5, 1, 1.5, 2, 2.5].map(chug)
  },
  // The bass strings on the strong beats, short chops of the top strings between:
  // island, ska and bouncy pop.
  bounce: {
    4: [
      down(0, 0.75, { reach: 'low' }),
      chop(0.5, 0.5),
      chop(1.5, 0.55),
      down(2, 0.65, { reach: 'low' }),
      chop(2.5, 0.5),
      chop(3.5, 0.55)
    ],
    3: [down(0, 0.75, { reach: 'low' }), chop(0.5, 0.5), chop(1.5, 0.5), chop(2.5, 0.5)]
  }
}

/** The strings a stroke catches, in the order the pick crosses them. */
function struck(notes: StrumNote[], step: Step): StrumNote[] {
  const reach = step.reach ?? (step.direction === 'up' ? 'high' : 'all')
  const caught =
    reach === 'all'
      ? notes
      : reach === 'high'
        ? notes.filter((n) => n.string >= UP_STRUM_LOWEST_STRING)
        : notes.slice(0, LOW_STRUM_STRINGS)
  return step.direction === 'up' ? [...caught].reverse() : caught
}

/**
 * A bar's strokes with every chord change in it (in beats) struck on time: a player
 * hits the new chord as it arrives, with a full down strum, rather than waiting for the
 * pattern's next stroke.
 */
function withChanges(steps: Step[], changes: number[]): Step[] {
  const near = (a: number, b: number): boolean => Math.abs(a - b) < SAME_STROKE_BEATS
  const kept = steps.map((step) =>
    changes.some((c) => near(c, step.beat))
      ? { ...step, direction: 'down' as const, reach: undefined }
      : step
  )
  const added = changes
    .filter((c) => !steps.some((step) => near(c, step.beat)))
    .map((c) => down(c, CHANGE_STRENGTH))
  return [...kept, ...added].sort((a, b) => a.beat - b.beat)
}

const chordAt = (chords: ChordSegment[], sec: number): number =>
  chords.findIndex((c) => sec >= c.start && sec < c.end)

/**
 * Which string a fingerpicked step plays: T is the thumb on the bass, 1 2 3 the fingers
 * on the top three strings of the chord, low to high.
 */
type Pick = 'T' | '1' | '2' | '3'

// The "Fingerpick" feel, T 1 2 1 3 1 2 1 in eighths: the thumb on the bass, then the
// fingers rolling over the top strings, as folk and ballad players do. Waltz time plays
// its first six.
const PICK: Record<number, Pick[]> = {
  4: ['T', '1', '2', '1', '3', '1', '2', '1'],
  3: ['T', '1', '2', '1', '3', '1']
}
// The thumb lands a little firmer than the fingers.
const PICK_LEVEL: Record<Pick, number> = { T: 0.9, '1': 0.6, '2': 0.6, '3': 0.65 }

/** The note a step plucks, from the chord's notes (low string first). */
function pickedNote(notes: StrumNote[], pick: Pick): StrumNote | undefined {
  if (pick === 'T') return notes[0]
  const top = notes.slice(-3)
  return top[Number(pick) - 1] ?? top.at(-1)
}

/** One stroke of a pattern: a strum across the chord, or a single picked string. */
interface Stroke {
  notes: StrumNote[]
  strength: number
  direction: 'down' | 'up'
  holdBeats?: number
}

/**
 * Every strum or pick over a chart, in timeline seconds, each bar played its own way
 * (strummed unless `feels` says otherwise).
 */
export function eventsFor(timeline: StrumTimeline, feels: ChordFeel[] = []): StrumEvent[] {
  const { secPerBeat, beatsPerBar } = timeline
  const barSec = secPerBeat * beatsPerBar
  const bars = Math.round((timeline.endSec - timeline.startSec) / barSec)
  const events: StrumEvent[] = []
  let lastSegment = -1
  const play = (time: number, stroke: (notes: StrumNote[], changed: boolean) => Stroke): void => {
    // Looked up a hair late, so a stroke on a change, a rounding error early, plays the
    // new chord.
    const segment = chordAt(timeline.chords, time + SAME_STROKE_BEATS * secPerBeat)
    const chord = timeline.chords[segment]?.chord
    if (!chord) return
    const changed = segment !== lastSegment
    lastSegment = segment
    const { notes, strength, direction, holdBeats } = stroke(guitarNotes(chord), changed)
    if (!notes.length) return
    const wobble = 1 - VARIATION * ((events.length * GOLDEN) % 1)
    events.push({
      time,
      notes,
      velocity: (changed ? Math.max(strength, STRUM_CHANGE_ACCENT) : strength) * wobble,
      direction,
      ...(holdBeats ? { holdSec: holdBeats * secPerBeat } : {})
    })
  }
  for (let bar = 0; bar < bars; bar++) {
    const barStart = timeline.startSec + bar * barSec
    const feel = guitarFeel(feels[bar] ?? 'strum')
    if (feel === 'pick') {
      const steps = PICK[beatsPerBar] ?? PICK[4]
      steps.forEach((pick, i) =>
        play(barStart + i * PICK_STEP_BEATS * secPerBeat, (notes, changed) => {
          // A new chord always starts on its bass, wherever in the pattern it lands.
          const note = pickedNote(notes, changed ? 'T' : pick)
          return { notes: note ? [note] : [], strength: PICK_LEVEL[pick], direction: 'down' }
        })
      )
      continue
    }
    const changes = timeline.chords
      .map((c) => (c.start - barStart) / secPerBeat)
      .filter((beat) => beat > SAME_STROKE_BEATS && beat < beatsPerBar - SAME_STROKE_BEATS)
    const pattern = PATTERNS[feel][beatsPerBar] ?? PATTERNS[feel][4]
    for (const step of withChanges(pattern, changes))
      play(barStart + step.beat * secPerBeat, (notes) => ({
        notes: struck(notes, step),
        strength: step.strength,
        direction: step.direction,
        holdBeats: step.holdBeats
      }))
  }
  return events
}
