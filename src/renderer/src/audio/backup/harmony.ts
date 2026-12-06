import { SongKey, pitchClass, scaleOf } from '../pitch/key'
import { PitchTrack } from '../pitch/pitch'
import { heldNote, phraseMean } from '../pitch/tuning'
import { NOTE_WINDOW_SEC } from '../pitch/constants'
import { mean } from '../dsp/stats'
import { CHORD_HARMONY_SEMITONES, INTERVAL_EASE_SEC } from './constants'
import { CHORD_TONES, ChordSegment } from '../music/chords'
import { PITCH_CLASSES, SEMITONES_PER_OCTAVE } from '@shared/units'

/** The note `steps` along `scale` from `note` (a MIDI note in the scale), up or down. */
export function scaleStep(note: number, scale: readonly number[], steps: number): number {
  const place = scale.indexOf(pitchClass(note)) + steps
  const octaves = Math.floor(place / scale.length)
  const degree = place - octaves * scale.length
  return note - pitchClass(note) + octaves * PITCH_CLASSES + scale[degree]
}

/**
 * The note a backing singer harmonizes `note` with: the chord's nearest note a third or
 * a fourth above it (`steps` > 0) or below, and without a chord, or with none of its
 * notes there, `steps` along the key's scale.
 */
function harmonyNote(
  note: number,
  scale: readonly number[],
  steps: number,
  chord: ChordSegment['chord'] | undefined
): number {
  const { min, max } = CHORD_HARMONY_SEMITONES
  const direction = Math.sign(steps)
  const tones = chord ? CHORD_TONES[chord.quality].map((t) => (chord.root + t) % PITCH_CLASSES) : []
  for (let gap = min; gap <= max; gap++) {
    const candidate = note + direction * gap
    if (tones.includes(pitchClass(candidate))) return candidate
  }
  return scaleStep(note, scale, steps)
}

/** The chord playing at each time, read in order. */
function chordsAlong(chords: ChordSegment[]): (sec: number) => ChordSegment['chord'] | undefined {
  let at = 0
  return (sec) => {
    while (at > 0 && chords[at].start > sec) at--
    while (at < chords.length - 1 && chords[at].end <= sec) at++
    const c = chords[at]
    return c && c.start <= sec && sec < c.end ? c.chord : undefined
  }
}

/**
 * Fills each unpitched stretch with the intervals of the notes either side: the first
 * half keeps the note before, the second half takes the note after. With no notes at
 * all, nothing moves.
 */
function fillGaps(intervals: Float32Array): void {
  const known = (i: number): boolean => !Number.isNaN(intervals[i])
  let i = 0
  while (i < intervals.length) {
    if (known(i)) {
      i++
      continue
    }
    let end = i
    while (end < intervals.length && !known(end)) end++
    const before = i > 0 ? intervals[i - 1] : null
    const after = end < intervals.length ? intervals[end] : null
    const middle = Math.floor((i + end) / 2)
    for (let j = i; j < end; j++)
      intervals[j] = (j < middle ? (before ?? after) : (after ?? before)) ?? 0
    i = end
  }
}

/**
 * How much to scale the pitch at each hop to sing a harmony to the melody: over the
 * `chords` (in the take's own seconds), the chord's next note above or below; elsewhere
 * `steps` along the key's scale (2 is a third above, -2 a third below). Each note moves
 * by one interval as a whole, so its vibrato, slides and timing stay as sung.
 */
export function harmonyRatios(
  track: PitchTrack,
  key: SongKey,
  steps: number,
  chords: ChordSegment[] = []
): Float32Array {
  const scale = scaleOf(key)
  const chordAt = chordsAlong(chords)
  const aimed = phraseMean(track, NOTE_WINDOW_SEC)
  const intervals = new Float32Array(aimed.length).fill(NaN)
  let held: number | null = null
  for (let i = 0; i < aimed.length; i++) {
    if (Number.isNaN(aimed[i])) {
      held = null
      continue
    }
    held = heldNote(held, aimed[i], scale)
    intervals[i] = harmonyNote(held, scale, steps, chordAt(i * track.hopSec)) - held
  }
  fillGaps(intervals)
  // A centred average turns each change of interval into an even glide across it.
  const reach = Math.max(1, Math.round(INTERVAL_EASE_SEC / track.hopSec / 2))
  return intervals.map((_, i) => {
    const eased = mean(intervals.subarray(Math.max(0, i - reach), i + reach + 1))
    return 2 ** (eased / SEMITONES_PER_OCTAVE)
  })
}
