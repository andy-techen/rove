import { useEffect, useState } from 'react'
import { ChordSegment, NotesPlaying, chordsOf, notesOf } from '../../../audio/music/chords'
import { chordTimeline, notesTimeline } from './chords'
import { Project, tracksOf } from '../../song/project'

export interface SongChords {
  /** The chords on the timeline; null while Rove is still listening. */
  chords: ChordSegment[] | null
  /** The notes sounding in the music, beat by beat, on the timeline; null while listening. */
  notes: NotesPlaying[] | null
  /** There's music to listen to at all. */
  hasMusic: boolean
}

/** The music's chords and notes, heard from its first loaded recording and placed on the timeline. */
export function useChords(
  project: Project | undefined,
  audio: Record<string, AudioBuffer>
): SongChords {
  const file = project
    ? (tracksOf(project, 'backing')
        .flatMap((t) => t.clips)
        .find((c) => audio[c.file])?.file ?? null)
    : null
  const buffer = file ? audio[file] : undefined
  const [heard, setHeard] = useState<{
    buffer: AudioBuffer
    chords: ChordSegment[]
    notes: NotesPlaying[]
  } | null>(null)
  useEffect(() => {
    if (!buffer) return
    let cancelled = false
    void Promise.all([chordsOf(buffer), notesOf(buffer)]).then(
      ([chords, notes]) => !cancelled && setHeard({ buffer, chords, notes })
    )
    return () => {
      cancelled = true
    }
  }, [buffer])
  const ready = heard && heard.buffer === buffer && project && file
  return {
    chords: ready ? chordTimeline(project, file, heard.chords) : null,
    notes: ready ? notesTimeline(project, file, heard.notes) : null,
    hasMusic: !!buffer
  }
}
