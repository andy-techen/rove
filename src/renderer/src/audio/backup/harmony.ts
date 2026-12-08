import { SongKey, nearestNote, pitchClass, scaleOf } from '../pitch/key'
import { PitchTrack, hzToMidi } from '../pitch/pitch'
import { median } from '../dsp/stats'
import {
  HARMONY_RUB,
  HARMONY_WAVER_SHARE,
  MAX_HARMONY_WAVER,
  MIN_GLIDE_SEC,
  MIN_NOTE_SEC,
  NOTE_SPLIT_SEMITONES,
  SAME_NOTE_SEMITONES,
  STEADY_RANGE_SEMITONES,
  STEADY_REACH_SEC
} from './constants'
import type { NotesPlaying } from '../music/chords'
import { PERFECT_FOURTH_SEMITONES, PITCH_CLASSES, SEMITONES_PER_OCTAVE } from '@shared/units'

/** The note `steps` along `scale` from `note` (a MIDI note in the scale), up or down. */
export function scaleStep(note: number, scale: readonly number[], steps: number): number {
  const place = scale.indexOf(pitchClass(note)) + steps
  const octaves = Math.floor(place / scale.length)
  const degree = place - octaves * scale.length
  return note - pitchClass(note) + octaves * PITCH_CLASSES + scale[degree]
}

/**
 * How hard a note rubs against `strength` (the music, loudest 1): how much more clearly
 * the music plays a note a semitone away than this one.
 */
function rub(note: number, strength: number[]): number {
  const pc = pitchClass(note)
  const near = Math.max(strength[(pc + 1) % PITCH_CLASSES], strength[(pc + 11) % PITCH_CLASSES])
  return near - strength[pc]
}

/**
 * The note a backing singer harmonizes `note` with: the third above it (`steps` > 0) or
 * below in the key, as they sing through a line, unless it rubs against the `music`.
 * There, the fourth, when it's a true fourth that rubs less.
 */
function harmonyNote(
  note: number,
  scale: readonly number[],
  steps: number,
  strength: number[] | undefined
): number {
  const third = scaleStep(note, scale, steps)
  if (!strength || rub(third, strength) <= HARMONY_RUB) return third
  const fourth = scaleStep(note, scale, steps + Math.sign(steps))
  const trueFourth = Math.abs(fourth - note) === PERFECT_FOURTH_SEMITONES
  return trueFourth && rub(fourth, strength) < rub(third, strength) ? fourth : third
}

/** How strongly each note sounds in `music` from `from` to `to` (seconds), the loudest 1. */
function strengthBetween(music: NotesPlaying[], from: number, to: number): number[] | undefined {
  const sum = new Array<number>(PITCH_CLASSES).fill(0)
  for (const { start, end, strength } of music) {
    const overlap = Math.min(end, to) - Math.max(start, from)
    if (overlap > 0) strength.forEach((x, pc) => (sum[pc] += x * overlap))
  }
  const loudest = Math.max(...sum)
  return loudest > 0 ? sum.map((x) => x / loudest) : undefined
}

/**
 * Fills each unpitched stretch by gliding from the interval before it to the one after.
 * With no notes at all, nothing moves.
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
    for (let j = i; j < end; j++) {
      const along = (j - i + 1) / (end - i + 1)
      intervals[j] =
        before !== null && after !== null
          ? before + (after - before) * along
          : (before ?? after ?? 0)
    }
    i = end
  }
}

/** A note the lead holds, from hop `start` up to `end`, sung around `centre` (MIDI). */
interface Held {
  start: number
  end: number
  centre: number
}

/**
 * Where the lead holds a note: its pitch stays in a narrow band for a moment either side,
 * as it does through vibrato but not through a slide, a scoop or a blip, for long enough
 * to be a note. A held stretch that wanders a long way becomes two notes.
 */
function heldNotes(sung: Float32Array, hopSec: number): Held[] {
  const reach = Math.max(1, Math.round(STEADY_REACH_SEC / hopSec))
  const steady = (i: number): boolean => {
    if (Number.isNaN(sung[i])) return false
    let low = sung[i]
    let high = sung[i]
    for (let k = Math.max(0, i - reach); k <= Math.min(sung.length - 1, i + reach); k++) {
      if (Number.isNaN(sung[k])) continue
      low = Math.min(low, sung[k])
      high = Math.max(high, sung[k])
    }
    return high - low <= STEADY_RANGE_SEMITONES
  }
  const notes: Held[] = []
  let note: { start: number; end: number; sum: number } | null = null
  const close = (): void => {
    if (note && (note.end - note.start) * hopSec >= MIN_NOTE_SEC)
      notes.push({ start: note.start, end: note.end, centre: note.sum / (note.end - note.start) })
    note = null
  }
  for (let i = 0; i < sung.length; i++) {
    if (!steady(i)) {
      close()
      continue
    }
    const centre = note && note.sum / (note.end - note.start)
    if (note && note.end === i && Math.abs(sung[i] - centre!) <= NOTE_SPLIT_SEMITONES) {
      note.end++
      note.sum += sung[i]
    } else {
      close()
      note = { start: i, end: i + 1, sum: sung[i] }
    }
  }
  close()
  return notes
}

/**
 * The harmony's pitch (MIDI) at each hop, NaN where nothing is sung. Each note the lead
 * holds gets a harmony note: the third above or below it in the key (`steps` > 0 or < 0),
 * or the fourth where the third rubs against the `music` (in the take's own seconds),
 * sung in tune with a little of the lead's vibrato. Between two
 * notes the harmony slides as the lead does, as far along as the lead is; into a phrase's
 * first note and out of its last, and through a phrase that never settles, it moves with
 * the lead a harmony away.
 */
function harmonyLine(
  track: PitchTrack,
  key: SongKey,
  steps: number,
  music: NotesPlaying[]
): Float32Array {
  const scale = scaleOf(key)
  const sung = Float32Array.from(track.f0, (f) => (f > 0 ? hzToMidi(f) : NaN))
  const notes = heldNotes(sung, track.hopSec).map((held) => {
    const strength = strengthBetween(music, held.start * track.hopSec, held.end * track.hopSec)
    return {
      ...held,
      harmony: harmonyNote(nearestNote(held.centre, scale), scale, steps, strength)
    }
  })
  type Note = (typeof notes)[number]
  const line = new Float32Array(sung.length).fill(NaN)
  let start = 0
  while (start < sung.length) {
    if (Number.isNaN(sung[start])) {
      start++
      continue
    }
    let end = start
    while (end < sung.length && !Number.isNaN(sung[end])) end++
    let inPhrase = notes.filter((n) => n.start >= start && n.end <= end)
    if (!inPhrase.length) {
      // Nothing held still for long: the harmony moves with the whole phrase, a harmony
      // away from its middle pitch.
      const centre = median(Array.from(sung.subarray(start, end)))
      const strength = strengthBetween(music, start * track.hopSec, end * track.hopSec)
      const away = harmonyNote(nearestNote(centre, scale), scale, steps, strength) - centre
      for (let i = start; i < end; i++) line[i] = sung[i] + away
      start = end
      continue
    }
    // Every change of note gets a stretch to slide across, even where the lead's notes
    // meet: each note gives up its edge to it.
    const glide = Math.round(MIN_GLIDE_SEC / track.hopSec / 2)
    inPhrase = inPhrase.map((n) => ({ ...n }))
    for (let k = 1; k < inPhrase.length; k++) {
      const [a, b] = [inPhrase[k - 1], inPhrase[k]]
      const short = 2 * glide - (b.start - a.end)
      if (short <= 0) continue
      a.end = Math.max(a.start + 1, a.end - Math.ceil(short / 2))
      b.start = Math.min(b.end - 1, b.start + Math.ceil(short / 2))
    }
    let next = 0
    for (let i = start; i < end; i++) {
      while (next < inPhrase.length && inPhrase[next].end <= i) next++
      const before: Note | undefined = inPhrase[next - 1]
      const at: Note | undefined = inPhrase[next]
      const s = sung[i]
      if (at && at.start <= i) {
        const waver = HARMONY_WAVER_SHARE * (s - at.centre)
        line[i] = at.harmony + Math.max(-MAX_HARMONY_WAVER, Math.min(MAX_HARMONY_WAVER, waver))
      } else if (before && at) {
        const rise = at.centre - before.centre
        const along =
          Math.abs(rise) >= SAME_NOTE_SEMITONES
            ? (s - before.centre) / rise
            : (i - before.end + 1) / (at.start - before.end + 1)
        const p = Math.max(0, Math.min(1, along))
        line[i] = before.harmony + p * (at.harmony - before.harmony)
      } else {
        const near = (at ?? before)!
        line[i] = s + near.harmony - near.centre
      }
    }
    start = end
  }
  return line
}

/** How much to scale the pitch at each hop to sing the harmony (`harmonyLine`). */
export function harmonyRatios(
  track: PitchTrack,
  key: SongKey,
  steps: number,
  music: NotesPlaying[] = []
): Float32Array {
  const line = harmonyLine(track, key, steps, music)
  const intervals = Float32Array.from(line, (pitch, i) =>
    track.f0[i] > 0 ? pitch - hzToMidi(track.f0[i]) : NaN
  )
  fillGaps(intervals)
  return intervals.map((interval) => 2 ** (interval / SEMITONES_PER_OCTAVE))
}
