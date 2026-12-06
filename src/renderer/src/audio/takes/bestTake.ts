// Best take: splits a stretch the singer sang several times into lines, then picks the
// take that sings each line best, cutting between takes as rarely as it can.
import { phrasesOf } from '../engine/harmonySync'
import { hzToMidi, type PitchTrack } from '../pitch/pitch'
import { nearestNote } from '../pitch/key'
import { NOTE_WINDOW_SEC } from '../pitch/constants'
import { clamp, dbToGain, gainToDb } from '../dsp/units'
import { mean } from '../dsp/stats'
import {
  CLIP_LEVEL,
  CLIP_WEIGHT,
  CLIPPED_SHARE_FULL,
  MATCHED_PEAK_MAX,
  MAX_LEVEL_MATCH_DB,
  MIN_LINE_GAP_SEC,
  MIN_LINE_SEC,
  NEWER_BONUS,
  NO_PITCH_SEMITONES,
  QUIET_BELOW_DB,
  SWITCH_COST,
  TAKE_EDGE_TOLERANCE_SEC,
  TUNE_WEIGHT
} from './constants'

/** A take ready to be weighed: its audio, its pitch, and where it sits on the timeline. */
export interface TakeAudio {
  file: string
  /** Where the start of its file falls on the timeline. */
  origin: number
  /** The part of the timeline it was sung over. */
  from: number
  to: number
  samples: Float32Array
  sampleRate: number
  pitch: PitchTrack
  /** The notes of the key it was sung in. */
  scale: readonly number[]
}

/** A line: where it's cut, and where the singing in it starts and stops. */
export interface Line {
  from: number
  to: number
  sungFrom: number
  sungTo: number
}

/** A line and the take Best take chose for it. */
export interface PickedLine {
  from: number
  to: number
  file: string
}

/** Best take's choice: a take for each line, and the gains that match takes' levels. */
export interface BestTakeResult {
  lines: PickedLine[]
  /** By file: how much to turn each take up or down to sit at the newest take's level. */
  gains: Record<string, number>
}

/**
 * The lines sung across `from` to `to`: every take's sung parts, merged where they
 * overlap or nearly touch, cut halfway through each pause between them. A line too short
 * to choose a take for joins the neighbour across the shorter pause.
 */
export function linesIn(
  window: { from: number; to: number },
  takes: Pick<TakeAudio, 'origin' | 'samples' | 'sampleRate'>[]
): Line[] {
  const sung = takes
    .flatMap((take) =>
      phrasesOf(take.samples, take.sampleRate).map((p) => ({
        from: Math.max(window.from, take.origin + p.from),
        to: Math.min(window.to, take.origin + p.to)
      }))
    )
    .filter((run) => run.to > run.from)
    .sort((a, b) => a.from - b.from)
  const merged: { from: number; to: number }[] = []
  for (const run of sung) {
    const last = merged[merged.length - 1]
    if (last && run.from - last.to < MIN_LINE_GAP_SEC) last.to = Math.max(last.to, run.to)
    else merged.push({ ...run })
  }
  const cuts = merged.slice(1).map((run, i) => (merged[i].to + run.from) / 2)
  const edges = [window.from, ...cuts, window.to]
  return withoutShortLines(
    merged.map((run, i) => ({
      from: edges[i],
      to: edges[i + 1],
      sungFrom: run.from,
      sungTo: run.to
    }))
  )
}

/** Joins the shortest line to a neighbour until every line is long enough (or one is left). */
function withoutShortLines(lines: Line[]): Line[] {
  const out = [...lines]
  const span = (line: Line): number => line.to - line.from
  while (out.length > 1) {
    const i = out.reduce((s, line, k) => (span(line) < span(out[s]) ? k : s), 0)
    if (span(out[i]) >= MIN_LINE_SEC) break
    const prev = out[i - 1]
    const next = out[i + 1]
    const gapBefore = prev ? out[i].sungFrom - prev.sungTo : Infinity
    const gapAfter = next ? next.sungFrom - out[i].sungTo : Infinity
    const j = gapBefore <= gapAfter ? i - 1 : i + 1
    const [a, b] = j < i ? [out[j], out[i]] : [out[i], out[j]]
    out.splice(Math.min(i, j), 2, {
      from: a.from,
      to: b.to,
      sungFrom: a.sungFrom,
      sungTo: b.sungTo
    })
  }
  return out
}

/** A take's samples from `from` to `to` on the timeline. */
function slice(take: TakeAudio, from: number, to: number): Float32Array {
  const at = (sec: number): number =>
    Math.max(0, Math.min(take.samples.length, Math.round((sec - take.origin) * take.sampleRate)))
  return take.samples.subarray(at(from), at(to))
}

function levelDb(samples: Float32Array): number {
  let sum = 0
  for (const s of samples) sum += s * s
  return gainToDb(Math.sqrt(sum / Math.max(1, samples.length)))
}

function peakOf(samples: Float32Array): number {
  let peak = 0
  for (const s of samples) peak = Math.max(peak, Math.abs(s))
  return peak
}

function clippedShare(samples: Float32Array): number {
  let clipped = 0
  for (const s of samples) if (Math.abs(s) >= CLIP_LEVEL) clipped++
  return clipped / Math.max(1, samples.length)
}

/**
 * How far, on average, the notes held from `from` to `to` sit from the nearest note of
 * the key, in semitones. Each hop is averaged with its neighbours in the same phrase, so
 * vibrato and slides don't count as out of tune. Null when no pitch was heard.
 */
function offKey(take: TakeAudio, from: number, to: number): number | null {
  const { hopSec, f0 } = take.pitch
  const first = Math.max(0, Math.floor((from - take.origin) / hopSec))
  const last = Math.min(f0.length, Math.ceil((to - take.origin) / hopSec))
  const reach = Math.max(1, Math.round(NOTE_WINDOW_SEC / hopSec / 2))
  const off: number[] = []
  for (let i = first; i < last; i++) {
    if (f0[i] <= 0) continue
    const near: number[] = []
    for (let k = i; k >= Math.max(first, i - reach) && f0[k] > 0; k--) near.push(hzToMidi(f0[k]))
    for (let k = i + 1; k <= Math.min(last - 1, i + reach) && f0[k] > 0; k++)
      near.push(hzToMidi(f0[k]))
    const held = mean(near)
    off.push(Math.abs(held - nearestNote(held, take.scale)))
  }
  return off.length ? mean(off) : null
}

const argmax = (values: number[]): number => {
  const top = Math.max(...values)
  return top === -Infinity ? -1 : values.indexOf(top)
}

/**
 * Picks one option per line to score the most in all, where moving from one option to
 * another between lines costs `switchCost`. A null score can't be picked; a line with no
 * option gets -1, and the lines either side of it are chosen on their own.
 */
export function chooseTakes(scores: (number | null)[][], switchCost: number): number[] {
  const best: number[][] = []
  const back: number[][] = []
  scores.forEach((line, i) => {
    const prev = i > 0 && best[i - 1].some(isFinite) ? best[i - 1] : null
    back.push(line.map(() => -1))
    best.push(
      line.map((score, k) => {
        if (score === null) return -Infinity
        if (!prev) return score
        let top = -Infinity
        prev.forEach((p, j) => {
          const total = p + score - (j === k ? 0 : switchCost)
          if (total > top) {
            top = total
            back[i][k] = j
          }
        })
        return top
      })
    )
  })
  const picks = new Array<number>(scores.length).fill(-1)
  let k = -1
  for (let i = scores.length - 1; i >= 0; i--) {
    if (k < 0) k = argmax(best[i])
    picks[i] = k
    k = k >= 0 ? back[i][k] : -1
  }
  return picks
}

const sangAll = (take: TakeAudio, line: Line): boolean =>
  take.from <= line.from + TAKE_EDGE_TOLERANCE_SEC && take.to >= line.to - TAKE_EDGE_TOLERANCE_SEC

/**
 * The gain that brings each take to the newest take's level, compared over the lines both
 * sang, so lines from different takes sit together. Within a take the singer's own rises
 * and falls stay as sung. A take that shares no line with the newest is left out.
 */
function matchedGains(takes: TakeAudio[], lines: Line[]): Record<string, number> {
  const newest = takes.at(-1)
  if (!newest) return {}
  const gains: Record<string, number> = { [newest.file]: 1 }
  for (const take of takes.slice(0, -1)) {
    const shared = lines.filter((line) => sangAll(take, line) && sangAll(newest, line))
    if (shared.length === 0) continue
    const apart = mean(
      shared.map(
        (l) =>
          levelDb(slice(newest, l.sungFrom, l.sungTo)) - levelDb(slice(take, l.sungFrom, l.sungTo))
      )
    )
    const peak = peakOf(slice(take, take.from, take.to))
    const headroom = peak > 0 ? Math.max(1, MATCHED_PEAK_MAX / peak) : 1
    gains[take.file] = Math.min(
      dbToGain(clamp(apart, -MAX_LEVEL_MATCH_DB, MAX_LEVEL_MATCH_DB)),
      headroom
    )
  }
  return gains
}

/**
 * The best take for each line sung across `from` to `to`. `takes` are in the order they
 * were sung. A line only some takes sang is picked from those; a take that barely sang a
 * line isn't considered for it.
 */
export function bestTakeLines(
  takes: TakeAudio[],
  window: { from: number; to: number }
): BestTakeResult {
  const lines = linesIn(window, takes)
  const newest = Math.max(1, takes.length - 1)
  const scores = lines.map((line) => {
    const sang = takes.map((t) => sangAll(t, line))
    const levels = takes.map((t, i) =>
      sang[i] ? levelDb(slice(t, line.sungFrom, line.sungTo)) : -Infinity
    )
    const loudest = Math.max(...levels)
    return takes.map((take, i) => {
      if (!sang[i] || levels[i] < loudest - QUIET_BELOW_DB) return null
      const off = offKey(take, line.sungFrom, line.sungTo) ?? NO_PITCH_SEMITONES
      const clipped = Math.min(
        1,
        clippedShare(slice(take, line.sungFrom, line.sungTo)) / CLIPPED_SHARE_FULL
      )
      return -off * TUNE_WEIGHT - clipped * CLIP_WEIGHT + (NEWER_BONUS * i) / newest
    })
  })
  const picks = chooseTakes(scores, SWITCH_COST)
  return {
    lines: lines.flatMap((line, i) =>
      picks[i] < 0 ? [] : [{ from: line.from, to: line.to, file: takes[picks[i]].file }]
    ),
    gains: matchedGains(takes, lines)
  }
}
