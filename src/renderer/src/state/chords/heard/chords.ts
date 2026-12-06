import { ChordSegment, NotesPlaying } from '../../../audio/music/chords'
import { PITCH_CLASSES } from '@shared/units'
import { Project, musicOf, tracksOf } from '../../song/project'
import { TIME_PRECISION } from '../../song/project/constants'

// Times are rounded so chords that meet share an edge exactly.
const tidy = (sec: number): number => Math.round(sec * TIME_PRECISION) / TIME_PRECISION

/**
 * What was heard in one music recording, placed on the timeline as the music plays: each
 * of its clips shows the stretch it plays, at the music's speed, `transposed` to its key.
 */
function placed<T extends { start: number; end: number }>(
  project: Project,
  file: string,
  heard: T[],
  transposed: (segment: T, semitones: number) => T
): T[] {
  const { speed, semitones } = musicOf(project)
  const clips = tracksOf(project, 'backing')
    .flatMap((t) => t.clips)
    .filter((c) => c.file === file)
    .sort((a, b) => a.start - b.start)
  return clips.flatMap((clip) => {
    // Clip times are in time as played; the recording's own seconds run `speed` times faster.
    const from = clip.offset * speed
    const to = (clip.offset + clip.duration) * speed
    const place = (sec: number): number => tidy(clip.start + sec / speed - clip.offset)
    return heard
      .filter((s) => s.end > from && s.start < to)
      .map((s) => ({
        ...transposed(s, semitones),
        start: place(Math.max(s.start, from)),
        end: place(Math.min(s.end, to))
      }))
  })
}

const pitchClassUp = (pc: number, semitones: number): number =>
  (((pc + semitones) % PITCH_CLASSES) + PITCH_CLASSES) % PITCH_CLASSES

/** Chords heard in one music recording, placed on the timeline. */
export const chordTimeline = (
  project: Project,
  file: string,
  heard: ChordSegment[]
): ChordSegment[] =>
  placed(project, file, heard, (s, semitones) => ({
    ...s,
    chord: s.chord && { ...s.chord, root: pitchClassUp(s.chord.root, semitones) }
  }))

/** The notes heard in one music recording, placed on the timeline. */
export const notesTimeline = (
  project: Project,
  file: string,
  heard: NotesPlaying[]
): NotesPlaying[] =>
  placed(project, file, heard, (s, semitones) => ({
    ...s,
    strength: s.strength.map((_, pc) => s.strength[pitchClassUp(pc, -semitones)])
  }))

/** The chord playing at `positionSec`, or -1 outside the music. */
export const activeChordIndex = (chords: ChordSegment[], positionSec: number): number =>
  chords.findIndex((c) => positionSec >= c.start && positionSec < c.end)
