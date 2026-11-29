// The takes a vocal track keeps, and Best take's lines built from them. Like every edit,
// these only change clip windows; the takes' files are never touched.
import { insertClip } from './clips'
import { MIN_RETAKE_OVERLAP_SEC, TAKE_EDGE_TOLERANCE_SEC } from '../../../audio/takes/constants'
import { TAKE_JOIN_FADE_SEC } from './constants'
import { mapTrack } from './tracks'
import type { Clip, Project, Take, Track } from './types'

/** A take where it sits now, numbered in the order it was sung. */
export interface PlacedTake {
  file: string
  number: number
  /** Where the start of its file falls on the timeline. */
  origin: number
  /** The part of the timeline it was sung over. */
  from: number
  to: number
  semitones?: number
  /** Best take's level match for it. */
  gain?: number
}

/** A line Best take lays down: where it sits, the take that sings it and Rove's pick. */
export interface TakeLine {
  from: number
  to: number
  file: string
  pick: string
}

/** One take a line could come from, as the take picker lists it. */
export interface TakeChoice {
  number: number
  file: string
  /** The line plays this take now. */
  playing: boolean
  /** Rove picked this take for the line. */
  pick: boolean
}

/** Remembers a take just recorded on a vocal track, for Best take to pick from. */
export function withTake(project: Project, trackId: string, take: Take): Project {
  return mapTrack(project, trackId, (t) =>
    t.role === 'vocal' ? { ...t, takes: [...(t.takes ?? []), take] } : t
  )
}

/**
 * Each take of a track where it sits now. A take still playing somewhere follows its
 * clips, so lining up or moving them carries the take along.
 */
export function placedTakes(track: Track): PlacedTake[] {
  return (track.takes ?? []).map((take, i) => {
    const clip = track.clips.find((c) => c.file === take.file)
    const origin = clip ? clip.start - clip.offset : take.start - take.offset
    const from = origin + take.offset
    return {
      file: take.file,
      number: i + 1,
      origin,
      from,
      to: from + take.duration,
      ...(take.semitones ? { semitones: take.semitones } : {}),
      ...(take.gain ? { gain: take.gain } : {})
    }
  })
}

const overlap = (a: { from: number; to: number }, b: { from: number; to: number }): number =>
  Math.min(a.to, b.to) - Math.max(a.from, b.from)

/**
 * The stretch Best take works over: the newest take (the newest that sang into `near`,
 * when given), as long as an earlier take sang enough of it too. Null when nothing there
 * was sung twice.
 */
export function retakeStretch(
  track: Track,
  near?: { from: number; to: number }
): { from: number; to: number } | null {
  const takes = placedTakes(track).filter((t) => !near || overlap(t, near) > 0)
  const newest = takes.at(-1)
  if (!newest) return null
  const sungBefore = placedTakes(track).some(
    (t) => t.number < newest.number && overlap(t, newest) >= MIN_RETAKE_OVERLAP_SEC
  )
  return sungBefore ? { from: newest.from, to: newest.to } : null
}

/** The takes that sang all of `from` to `to`. */
export const takesCovering = (track: Track, from: number, to: number): PlacedTake[] =>
  placedTakes(track).filter(
    (take) => take.from <= from + TAKE_EDGE_TOLERANCE_SEC && take.to >= to - TAKE_EDGE_TOLERANCE_SEC
  )

/** The clip that plays `take` over the same stretch of the timeline as `clip`. */
function playedFrom(clip: Clip, take: PlacedTake): Clip {
  const played: Clip = { ...clip, file: take.file, offset: clip.start - take.origin }
  if (take.semitones) played.semitones = take.semitones
  else delete played.semitones
  if (take.gain) played.gain = take.gain
  else delete played.gain
  return played
}

/**
 * Lays Best take's lines over a track as one group, each from its take and in time with
 * where it was sung, faded a touch at the joins between them. `gains` match takes' levels
 * (by file; a take left out keeps its level), and follow a line swapped to that take.
 */
export function withBestTake(
  project: Project,
  trackId: string,
  lines: TakeLine[],
  gains: Record<string, number> = {}
): Project {
  return mapTrack(project, trackId, (original) => {
    const track: Track = {
      ...original,
      takes: original.takes?.map((take) => {
        if (!(take.file in gains)) return take
        const matched: Take = { ...take, gain: gains[take.file] }
        if (matched.gain === 1) delete matched.gain
        return matched
      })
    }
    const takes = new Map(placedTakes(track).map((take) => [take.file, take]))
    const group = crypto.randomUUID()
    const pieces = lines.flatMap((line, i): Clip[] => {
      const take = takes.get(line.file)
      if (!take) return []
      const piece: Clip = {
        id: crypto.randomUUID(),
        file: line.file,
        start: line.from,
        offset: 0,
        duration: line.to - line.from,
        fadeIn: i > 0 ? TAKE_JOIN_FADE_SEC : 0,
        fadeOut: i < lines.length - 1 ? TAKE_JOIN_FADE_SEC : 0,
        group,
        pick: line.pick
      }
      return [playedFrom(piece, take)]
    })
    return { ...track, clips: pieces.reduce(insertClip, track.clips) }
  })
}

/** The takes a line could come from, oldest first. Empty for a clip Best take didn't lay. */
export function takeChoices(project: Project, trackId: string, clipId: string): TakeChoice[] {
  const track = project.tracks.find((t) => t.id === trackId)
  const clip = track?.clips.find((c) => c.id === clipId)
  if (!track || !clip?.pick) return []
  return takesCovering(track, clip.start, clip.start + clip.duration).map((take) => ({
    number: take.number,
    file: take.file,
    playing: take.file === clip.file,
    pick: take.file === clip.pick
  }))
}

/** Changes clips of a track to play `file` instead, where that take sang all of them. */
function swapping(project: Project, trackId: string, ids: Set<string>, file: string): Project {
  const track = project.tracks.find((t) => t.id === trackId)
  if (!track) return project
  let changed = false
  const clips = track.clips.map((clip) => {
    if (!ids.has(clip.id) || clip.file === file) return clip
    const take = takesCovering(track, clip.start, clip.start + clip.duration).find(
      (t) => t.file === file
    )
    if (!take) return clip
    changed = true
    return playedFrom(clip, take)
  })
  return changed ? mapTrack(project, trackId, (t) => ({ ...t, clips })) : project
}

/** Plays one line from another take. */
export const withLineFrom = (
  project: Project,
  trackId: string,
  clipId: string,
  file: string
): Project => swapping(project, trackId, new Set([clipId]), file)

/** Plays every line of a Best take from one take, wherever that take sang the line. */
export function withTakeThroughout(
  project: Project,
  trackId: string,
  clipId: string,
  file: string
): Project {
  const track = project.tracks.find((t) => t.id === trackId)
  const clip = track?.clips.find((c) => c.id === clipId)
  if (!track || !clip) return project
  const lines = track.clips.filter(
    (c) => c.pick && (c.id === clipId || (clip.group && c.group === clip.group))
  )
  return swapping(project, trackId, new Set(lines.map((c) => c.id)), file)
}
