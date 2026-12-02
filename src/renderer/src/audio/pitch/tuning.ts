import { nearestNote } from './key'
import { PitchTrack, analysePitch, hzToMidi } from './pitch'
import { bufferOf, cachedRender, channelsOf } from '../dsp/renderCache'
import { hann } from '../dsp/fft'
import { clamp } from '../dsp/units'
import {
  MAX_CORRECTION_SEMITONES,
  HYSTERESIS_SEMITONES,
  GRAIN_HOP_SEC,
  NOTE_WINDOW_SEC,
  SETTLED_SEMITONES
} from './constants'
import { mean, median } from '../dsp/stats'
import { SEMITONES_PER_OCTAVE } from '@shared/units'

/** How hard and how fast to pull notes in tune, and which notes count as in tune. */
export interface Tuning {
  /** 0 leaves the voice alone, 1 lands exactly on the note. */
  strength: number
  /** How long a correction takes to settle; 0 is instant ("snappy"). */
  retuneSec: number
  /** Allowed pitch classes (0 = C). */
  scale: readonly number[]
  /** How far the music sits from concert pitch, in semitones: the notes move with it. */
  reference: number
}

/** The sung pitch hop by hop, in MIDI, NaN where nothing is sung. */
const midiOf = (track: PitchTrack): Float32Array =>
  track.f0.map((hz) => (hz > 0 ? hzToMidi(hz) : NaN))

/** A stretch of hops sung as one note, and the note it's heard as. */
interface NoteSpan {
  start: number
  end: number
  target: number
}

/**
 * Splits the singing into notes: a new note starts where the voice, heard a vibrato
 * cycle at a time, moves clearly closer to another note of the scale. A slide passes
 * through short notes of its own, which hold no settled hops and are let through.
 */
function noteSpans(pitch: Float32Array, tuning: Tuning, reach: number): NoteSpan[] {
  const spans: NoteSpan[] = []
  let runStart = 0
  for (let i = 0; i <= pitch.length; i++) {
    if (i < pitch.length && !Number.isNaN(pitch[i])) continue
    let span: NoteSpan | null = null
    for (let j = runStart; j < i; j++) {
      const lo = Math.max(runStart, j - reach)
      // The middle value, unlike the average, moves to a new note right where it starts.
      const heard = median(Array.from(pitch.subarray(lo, Math.min(i, j + reach + 1))))
      const nearest = nearestNote(heard - tuning.reference, tuning.scale) + tuning.reference
      if (
        !span ||
        Math.abs(heard - span.target) > Math.abs(heard - nearest) + HYSTERESIS_SEMITONES
      ) {
        span = { start: j, end: j + 1, target: nearest }
        spans.push(span)
      } else span.end = j + 1
    }
    runStart = i + 1
  }
  return spans
}

/**
 * Where the singer is aiming within a note, hop by hop, or NaN for a hop that's on its
 * way somewhere (a slide, a scoop into the note). Settled hops are averaged over about a
 * vibrato cycle, never reaching into the notes either side, so vibrato and small
 * wobbles average out and a short note is judged on itself alone.
 */
function aimedWithin(pitch: Float32Array, span: NoteSpan, reach: number): Float32Array {
  const { start, end } = span
  const width = Math.min(end - start, 2 * reach + 1)
  // The window slides to stay inside the note rather than shrinking at its edges, so it
  // still spans a whole vibrato cycle there.
  const windowAt = (j: number): [number, number] => {
    const lo = clamp(j - reach, start, end - width)
    return [lo, lo + width]
  }
  const settled = new Uint8Array(end - start)
  for (let j = start; j < end; j++) {
    const [lo, hi] = windowAt(j)
    const middle = median(Array.from(pitch.subarray(lo, hi)))
    settled[j - start] = Math.abs(pitch[j] - middle) <= SETTLED_SEMITONES ? 1 : 0
  }
  const aimed = new Float32Array(end - start).fill(NaN)
  for (let j = start; j < end; j++) {
    if (!settled[j - start]) continue
    const [lo, hi] = windowAt(j)
    const near: number[] = []
    for (let k = lo; k < hi; k++) if (settled[k - start]) near.push(pitch[k])
    aimed[j - start] = mean(near)
  }
  return aimed
}

/**
 * Fills the hops between settled notes (NaN) by easing from one note's correction to
 * the next, within each sung phrase: a slide keeps its shape as sung, and the pull
 * never flips from one note to the next mid-way.
 */
function bridgeGaps(wanted: Float32Array, voiced: (i: number) => boolean): void {
  let i = 0
  while (i < wanted.length) {
    if (!voiced(i) || !Number.isNaN(wanted[i])) {
      i++
      continue
    }
    let j = i
    while (j < wanted.length && voiced(j) && Number.isNaN(wanted[j])) j++
    const before = i > 0 && voiced(i - 1) ? wanted[i - 1] : NaN
    const after = j < wanted.length && voiced(j) ? wanted[j] : NaN
    for (let k = i; k < j; k++) {
      const share = (k - i + 1) / (j - i + 1)
      wanted[k] = Number.isNaN(before)
        ? Number.isNaN(after)
          ? 0
          : after
        : Number.isNaN(after)
          ? before
          : before + (after - before) * share
    }
    i = j
  }
}

/**
 * How much to scale the pitch at each hop of a pitch track: 1 leaves it, 2^(1/12)
 * raises it a semitone. Each note is moved as a whole, so its vibrato and expression
 * survive even at full strength; unpitched sounds (breaths, consonants) are left alone.
 */
export function correctionRatios(track: PitchTrack, tuning: Tuning): Float32Array {
  const ratios = new Float32Array(track.f0.length).fill(1)
  if (tuning.strength <= 0) return ratios
  const pitch = midiOf(track)
  const reach = Math.max(1, Math.round(NOTE_WINDOW_SEC / track.hopSec / 2))
  const wanted = new Float32Array(pitch.length).fill(NaN)
  for (const span of noteSpans(pitch, tuning, reach)) {
    const aimed = aimedWithin(pitch, span, reach)
    aimed.forEach((sung, k) => {
      if (Number.isNaN(sung)) return
      wanted[span.start + k] = clamp(
        (span.target - sung) * tuning.strength,
        -MAX_CORRECTION_SEMITONES,
        MAX_CORRECTION_SEMITONES
      )
    })
  }
  const voiced = (i: number): boolean => !Number.isNaN(pitch[i])
  bridgeGaps(wanted, voiced)

  // One-pole smoothing: covers ~63% of the way to a new correction per `retuneSec`.
  const follow = tuning.retuneSec > 0 ? 1 - Math.exp(-track.hopSec / tuning.retuneSec) : 1
  let correction = 0
  for (let i = 0; i < pitch.length; i++) {
    correction += follow * ((voiced(i) ? wanted[i] : 0) - correction)
    ratios[i] = 2 ** (correction / SEMITONES_PER_OCTAVE)
  }
  return ratios
}

/**
 * Re-pitches a take, keeping its timing: overlapping grains each read the original a
 * little faster or slower. Where the voice has a pitch, each grain's read position
 * is kept a whole number of periods from its neighbour's, so grains line up in phase
 * instead of smearing (the idea behind PSOLA). With every ratio at 1 the take comes
 * back sample for sample.
 */
export function shiftPitch(
  input: Float32Array,
  sampleRate: number,
  hopSec: number,
  ratios: Float32Array,
  f0: Float32Array
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(input.length)
  const hop = Math.max(1, Math.round(GRAIN_HOP_SEC * sampleRate))
  const grain = hop * 2
  const window = Float32Array.from(hann(grain, true))
  const frameAt = (n: number): number =>
    clamp(Math.round(n / sampleRate / hopSec), 0, ratios.length - 1)
  const sample = (pos: number): number => {
    const i = Math.floor(pos)
    if (i < 0 || i >= input.length) return 0
    const next = i + 1 < input.length ? input[i + 1] : 0
    return input[i] + (next - input[i]) * (pos - i)
  }

  let anchor = 0
  let previousRatio = 1
  for (let centre = 0; centre - hop < input.length; centre += hop) {
    const frame = frameAt(centre)
    const ratio = ratios[frame] ?? 1
    const period = f0[frame] > 0 ? sampleRate / f0[frame] : 0
    if (centre > 0) anchor += (hop * (ratio + previousRatio)) / 2
    // Stay within half a period of where this grain belongs, moving by whole periods.
    anchor = period > 0 ? anchor - Math.round((anchor - centre) / period) * period : centre
    previousRatio = ratio
    for (let k = 0; k < grain; k++) {
      const n = centre - hop + k
      if (n < 0 || n >= out.length) continue
      out[n] += window[k] * sample(anchor + (n - centre) * ratio)
    }
  }
  return out
}

// --- Tuned copies of takes.

const pitchTracks = new WeakMap<AudioBuffer, Promise<PitchTrack>>()

export const tuningKey = (tuning: Tuning): string =>
  `tuning:${tuning.strength.toFixed(3)}|${tuning.retuneSec.toFixed(3)}|${tuning.scale.join(',')}|${tuning.reference.toFixed(2)}`

/** The sung pitch of a take, measured once and remembered. */
export function pitchOf(buffer: AudioBuffer): Promise<PitchTrack> {
  let track = pitchTracks.get(buffer)
  if (!track) {
    track = analysePitch(buffer.getChannelData(0), buffer.sampleRate)
    pitchTracks.set(buffer, track)
  }
  return track
}

/** A tuned copy of a take. Every channel follows the pitch of the first. */
export function tuneBuffer(buffer: AudioBuffer, tuning: Tuning): Promise<AudioBuffer> {
  return cachedRender(buffer, tuningKey(tuning), async () => {
    const track = await pitchOf(buffer)
    const ratios = correctionRatios(track, tuning)
    const shifted = channelsOf(buffer).map((channel) =>
      shiftPitch(channel, buffer.sampleRate, track.hopSec, ratios, track.f0)
    )
    return bufferOf(shifted, buffer.sampleRate)
  })
}
