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
  GLIDE_SEMITONES_PER_SEC,
  FLATTEN_FROM_STRENGTH,
  VIBRATO_SMOOTH_SEC,
  VIBRATO_CYCLE_SEC,
  VIBRATO_LISTEN_SEC,
  VIBRATO_MIN_HZ,
  VIBRATO_MAX_HZ,
  VIBRATO_ECHO_FROM,
  VIBRATO_ECHO_FULL
} from './constants'
import { mean } from '../dsp/stats'
import { SEMITONES_PER_OCTAVE } from '@shared/units'

/** How hard and how fast to pull notes in tune, and which notes count as in tune. */
export interface Tuning {
  /** 0 leaves the voice alone, 1 lands exactly on the note. */
  strength: number
  /** How long a note takes to be pulled in once it starts; 0 is instant ("snappy"). */
  retuneSec: number
  /** Allowed pitch classes (0 = C). */
  scale: readonly number[]
}

/**
 * The average sung pitch (MIDI) of the pitched hops within `windowSec` around each hop,
 * within the same phrase, or NaN where nothing is sung.
 */
export function phraseMean(track: PitchTrack, windowSec: number): Float32Array {
  const reach = Math.max(1, Math.round(windowSec / track.hopSec / 2))
  const means = new Float32Array(track.f0.length).fill(NaN)
  let runStart = 0
  for (let i = 0; i <= track.f0.length; i++) {
    if (i < track.f0.length && track.f0[i] > 0) continue
    for (let j = runStart; j < i; j++) {
      const near: number[] = []
      for (let k = Math.max(runStart, j - reach); k < Math.min(i, j + reach + 1); k++) {
        near.push(hzToMidi(track.f0[k]))
      }
      means[j] = mean(near)
    }
    runStart = i + 1
  }
  return means
}

/**
 * The note in `scale` that `sung` (MIDI) is aiming at. The voice keeps `held` until it
 * moves clearly closer to another note, so vibrato across the midpoint doesn't flicker
 * between two; null means no note is held yet.
 */
export function heldNote(held: number | null, sung: number, scale: readonly number[]): number {
  const nearest = nearestNote(sung, scale)
  return held === null || Math.abs(sung - held) > Math.abs(sung - nearest) + HYSTERESIS_SEMITONES
    ? nearest
    : held
}

/**
 * The vibrato in the voice, hop by hop (semitones either side of the note, 0 where
 * there's none). The swing between a short and a long average holds both vibrato and
 * unsteady waver at the same speeds; vibrato is the part that repeats evenly, cycle
 * after cycle, so the swing is kept only where it echoes itself a cycle later.
 */
function vibratoOf(track: PitchTrack): Float32Array {
  const quick = phraseMean(track, VIBRATO_SMOOTH_SEC)
  const slow = phraseMean(track, VIBRATO_CYCLE_SEC)
  const swing = quick.map((q, i) => (Number.isNaN(q) ? 0 : q - slow[i]))
  const reach = Math.round(VIBRATO_LISTEN_SEC / track.hopSec / 2)
  const shortest = Math.round(1 / VIBRATO_MAX_HZ / track.hopSec)
  const longest = Math.round(1 / VIBRATO_MIN_HZ / track.hopSec)
  const vibrato = new Float32Array(swing.length)
  for (let i = 0; i < swing.length; i++) {
    if (Number.isNaN(quick[i])) continue
    const from = Math.max(0, i - reach)
    const to = Math.min(swing.length, i + reach)
    let best = 0
    for (let lag = shortest; lag <= longest; lag++) {
      let both = 0
      let self = 0
      let other = 0
      for (let k = from; k + lag < to; k++) {
        both += swing[k] * swing[k + lag]
        self += swing[k] ** 2
        other += swing[k + lag] ** 2
      }
      if (self > 0 && other > 0) best = Math.max(best, both / Math.sqrt(self * other))
    }
    const regular = clamp(
      (best - VIBRATO_ECHO_FROM) / (VIBRATO_ECHO_FULL - VIBRATO_ECHO_FROM),
      0,
      1
    )
    vibrato[i] = swing[i] * regular
  }
  return vibrato
}

/**
 * How much to scale the pitch at each hop of a pitch track: 1 leaves it, 2^(1/12)
 * raises it a semitone. Each note is moved as a whole; the top strengths also iron out
 * its waver, but never its vibrato. Unpitched sounds (breaths, consonants) are left alone.
 */
export function correctionRatios(track: PitchTrack, tuning: Tuning): Float32Array {
  const ratios = new Float32Array(track.f0.length).fill(1)
  if (tuning.strength <= 0) return ratios
  // The note the singer is aiming at: vibrato and small wobbles average out.
  const aimed = phraseMean(track, NOTE_WINDOW_SEC)
  const flatten = clamp(
    (tuning.strength - FLATTEN_FROM_STRENGTH) / (1 - FLATTEN_FROM_STRENGTH),
    0,
    1
  )
  // The voice moment to moment with its vibrato taken out, so ironing out the rest
  // leaves the vibrato as sung.
  const vibrato = vibratoOf(track)
  const sungNow = Float32Array.from(track.f0, (hz, i) => (hz > 0 ? hzToMidi(hz) - vibrato[i] : NaN))
  // Each note's pull eases in, ~63% of the way per `retuneSec` (one-pole), then follows
  // the voice hop by hop, so a held note's slow drift is corrected as it happens.
  const follow = tuning.retuneSec > 0 ? 1 - Math.exp(-track.hopSec / tuning.retuneSec) : 1
  let target: number | null = null
  let engaged = 0
  let correction = 0
  for (let i = 0; i < track.f0.length; i++) {
    const sung = aimed[i]
    if (!Number.isNaN(sung)) {
      target = heldNote(target, sung, tuning.scale)
      // While the voice slides between notes, let the slide through: correcting it
      // mid-way flips from one note's pull to the next and steps the pitch.
      const near = (j: number): number => {
        const pitch = aimed[j]
        return pitch === undefined || Number.isNaN(pitch) ? sung : pitch
      }
      const slope = Math.abs(near(i + 1) - near(i - 1)) / (2 * track.hopSec)
      const settled = clamp(1 - slope / GLIDE_SEMITONES_PER_SEC, 0, 1)
      const now = sung + (sungNow[i] - sung) * flatten
      engaged += follow * (1 - engaged)
      correction =
        clamp(
          (target - now) * tuning.strength * settled,
          -MAX_CORRECTION_SEMITONES,
          MAX_CORRECTION_SEMITONES
        ) * engaged
    } else {
      target = null
      engaged = 0
      correction -= follow * correction
    }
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
  `tuning:${tuning.strength.toFixed(3)}|${tuning.retuneSec.toFixed(3)}|${tuning.scale.join(',')}`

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
