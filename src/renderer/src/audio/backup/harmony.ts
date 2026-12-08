import { SongKey, nearestNote, pitchClass, scaleOf } from '../pitch/key'
import { PitchTrack, hzToMidi } from '../pitch/pitch'
import {
  HARMONY_RUB,
  MIN_NOTE_SEC,
  NOTE_SPLIT_SEMITONES,
  STEADY_RANGE_SEMITONES,
  STEADY_REACH_SEC
} from './constants'
import type { NotesPlaying } from '../music/chords'
import { PERFECT_FOURTH_SEMITONES, PITCH_CLASSES } from '@shared/units'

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
 * The note to harmonize `note` with: the third above it (`steps` > 0) or below in the
 * key, as a backing singer keeps to through a line, unless it rubs against the `music`.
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

/** A note the harmony guide plays, in seconds from the start of the take. */
export interface GuideNote {
  start: number
  end: number
  midi: number
}

/**
 * The notes a harmony guide plays under a lead, for the singer to sing along to. Each
 * note the lead holds gets the third above or below it in the key (`steps` > 0 or < 0),
 * or the fourth where the third rubs against the `music` (in the take's own seconds).
 * A line's first note starts with the line; each next one where the lead leaves the note
 * before, and the last holds to the end of the line. A line that never settles on a note
 * gets none.
 */
export function harmonyNotes(
  track: PitchTrack,
  key: SongKey,
  steps: number,
  music: NotesPlaying[] = []
): GuideNote[] {
  const scale = scaleOf(key)
  const hop = track.hopSec
  const sung = Float32Array.from(track.f0, (f) => (f > 0 ? hzToMidi(f) : NaN))
  const held = heldNotes(sung, hop)
  const notes: GuideNote[] = []
  let start = 0
  while (start < sung.length) {
    if (Number.isNaN(sung[start])) {
      start++
      continue
    }
    let end = start
    while (end < sung.length && !Number.isNaN(sung[end])) end++
    const line = held.filter((n) => n.start >= start && n.end <= end)
    line.forEach((n, k) => {
      const strength = strengthBetween(music, n.start * hop, n.end * hop)
      const midi = harmonyNote(nearestNote(n.centre, scale), scale, steps, strength)
      const to = (k < line.length - 1 ? n.end : end) * hop
      const last = notes.at(-1)
      if (k > 0 && last?.midi === midi) last.end = to
      else notes.push({ start: (k > 0 ? line[k - 1].end : start) * hop, end: to, midi })
    })
    start = end
  }
  return notes
}
