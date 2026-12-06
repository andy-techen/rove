import { clamp } from '../dsp/units'
import { hann } from '../dsp/fft'
import { lowpass } from '../dsp/resample'
import {
  LEVEL_MATCH_SEC,
  MARK_GUIDE_HZ,
  MARK_SEARCH_PERIODS,
  MAX_LEVEL_MATCH,
  MIN_GRAIN_OVERLAP,
  UNPITCHED_GRAIN_SEC
} from './constants'

/**
 * One mark per cycle of the voice wherever it has a note: the points the voice is cut
 * at, one cycle at a time. `guide` is the take with its upper harmonics filtered out, so
 * each cycle reads as one smooth swing.
 */
function pitchMarks(guide: Float32Array, period: (n: number) => number): number[] {
  const marks: number[] = []
  let n = 0
  while (n < guide.length) {
    const p = period(n)
    if (!p) {
      n++
      continue
    }
    const last = marks.at(-1)
    const inNote = last !== undefined && n - last < 2 * p
    // A note's first mark takes the biggest peak of its first cycle. Each later one goes
    // where its cycle best matches the cycle before, about a period on, so every cut
    // falls at the same place in the voice's swing and the cycles join without a seam.
    const reach = p * MARK_SEARCH_PERIODS
    const from = Math.max(0, Math.round(inNote ? n - reach : n))
    const to = Math.min(guide.length - 1, Math.round(inNote ? n + reach : n + p))
    let mark = from
    if (inNote && last !== undefined) {
      const half = Math.round(p / 2)
      let best = -Infinity
      for (let i = from; i <= to; i++) {
        let match = 0
        for (let k = -half; k < half; k++) match += (guide[last + k] ?? 0) * (guide[i + k] ?? 0)
        if (match > best) [best, mark] = [match, i]
      }
    } else for (let i = from; i <= to; i++) if (guide[i] > guide[mark]) mark = i
    if (last === undefined || mark - last >= p / 2) marks.push(mark)
    n = (marks.at(-1) ?? mark) + p
  }
  return marks
}

/**
 * Sings a take at another pitch in the same voice: each cycle of the voice is cut out
 * whole and laid back down closer together (higher) or further apart (lower), so the
 * note moves but the resonances of the singer's throat and mouth, which make it sound
 * like them, stay where they were (TD-PSOLA). `ratios` per pitch hop: 2^(4/12) sings
 * four semitones up. Breaths and consonants are left as they were.
 */
export function shiftVoice(
  input: Float32Array,
  sampleRate: number,
  hopSec: number,
  ratios: Float32Array,
  f0: Float32Array
): Float32Array<ArrayBuffer> {
  const frameAt = (n: number): number =>
    clamp(Math.round(n / sampleRate / hopSec), 0, f0.length - 1)
  const period = (n: number): number => {
    const hz = f0[frameAt(n)]
    return hz > 0 ? sampleRate / hz : 0
  }
  const guide = Float32Array.from(input)
  lowpass(guide, sampleRate, MARK_GUIDE_HZ)
  const marks = pitchMarks(guide, period)
  const out = new Float32Array(input.length)
  const weight = new Float32Array(input.length)
  const windows = new Map<number, Float64Array>()
  const lay = (from: number, at: number, half: number): void => {
    const window = windows.get(half) ?? hann(2 * half, true)
    windows.set(half, window)
    for (let k = 0; k < 2 * half; k++) {
      const src = from - half + k
      const dst = at - half + k
      if (src < 0 || src >= input.length || dst < 0 || dst >= out.length) continue
      out[dst] += window[k] * input[src]
      weight[dst] += window[k]
    }
  }

  const unpitched = Math.max(1, Math.round(UNPITCHED_GRAIN_SEC * sampleRate))
  let m = 0
  let at = 0
  while (at < out.length) {
    const here = Math.round(at)
    const p = period(here)
    while (m + 1 < marks.length && Math.abs(marks[m + 1] - here) <= Math.abs(marks[m] - here)) m++
    if (p && marks.length && Math.abs(marks[m] - here) < p) {
      // The cycle nearest this moment, laid here; the next goes a new period on.
      lay(marks[m], here, Math.round(p))
      at += p / (ratios[frameAt(here)] || 1)
    } else {
      lay(here, here, unpitched)
      at += unpitched
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= Math.max(weight[i], MIN_GRAIN_OVERLAP)
  return levelledTo(input, out, Math.max(1, Math.round(LEVEL_MATCH_SEC * sampleRate)))
}

const rms = (x: Float32Array, from: number, to: number): number => {
  let sum = 0
  for (let i = from; i < to; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, to - from))
}

/** `out` brought to `input`'s level stretch by stretch, the gain gliding between them. */
function levelledTo(
  input: Float32Array,
  out: Float32Array<ArrayBuffer>,
  block: number
): Float32Array<ArrayBuffer> {
  const blocks = Math.ceil(out.length / block)
  const gains = Array.from({ length: blocks }, (_, b) => {
    const [from, to] = [b * block, Math.min(out.length, (b + 1) * block)]
    const made = rms(out, from, to)
    return made > 0 ? clamp(rms(input, from, to) / made, 1 / MAX_LEVEL_MATCH, MAX_LEVEL_MATCH) : 1
  })
  for (let i = 0; i < out.length; i++) {
    // Between the centres of the stretches either side.
    const at = clamp(i / block - 0.5, 0, blocks - 1)
    const b = Math.floor(at)
    const next = gains[Math.min(b + 1, blocks - 1)]
    out[i] *= gains[b] + (next - gains[b]) * (at - b)
  }
  return out
}
